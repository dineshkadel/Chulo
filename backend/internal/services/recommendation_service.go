package services

import (
	"context"
	"fmt"
	"math"
	"sort"
	"strings"
	"unicode"

	"github.com/dineshkadel/backend/internal/models"
	"gorm.io/gorm"
)

type RecommendedRestaurant struct {
	models.Restaurant
	SimilarityScore float64 `json:"similarity_score"`
	Reason          string  `json:"reason"`
}

type RecommendationService struct {
	db *gorm.DB
}

func NewRecommendationService(db *gorm.DB) *RecommendationService {
	return &RecommendationService{db: db}
}

func tokenize(text string) []string {
	cleaned := strings.Map(func(r rune) rune {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return unicode.ToLower(r)
		}
		return ' '
	}, text)
	raw := strings.Fields(cleaned)
	stop := map[string]bool{
		"the": true, "and": true, "for": true, "with": true,
		"in": true, "of": true, "to": true, "a": true, "an": true,
	}
	out := make([]string, 0, len(raw))
	for _, w := range raw {
		if len(w) > 1 && !stop[w] {
			out = append(out, w)
		}
	}
	return out
}

func cosineSimilarity(a, b map[string]float64) float64 {
	var dot, normA, normB float64
	for k, va := range a {
		normA += va * va
		if vb, ok := b[k]; ok {
			dot += va * vb
		}
	}
	for _, vb := range b {
		normB += vb * vb
	}
	if normA == 0 || normB == 0 {
		return 0
	}
	return dot / (math.Sqrt(normA) * math.Sqrt(normB))
}

func (s *RecommendationService) RecommendForUser(ctx context.Context, userID uint, limit int) ([]RecommendedRestaurant, error) {
	if limit <= 0 || limit > 20 {
		limit = 8
	}

	var restaurants []models.Restaurant
	if err := s.db.WithContext(ctx).
		Where("is_active = ?", true).
		Preload("MenuItems", "is_available = ?", true).
		Find(&restaurants).Error; err != nil {
		return nil, err
	}
	if len(restaurants) == 0 {
		return []RecommendedRestaurant{}, nil
	}

	// Build document tokens per restaurant
	docs := make(map[uint][]string, len(restaurants))
	df := make(map[string]int)
	for _, r := range restaurants {
		var sb strings.Builder
		sb.WriteString(r.Name)
		sb.WriteByte(' ')
		sb.WriteString(r.CuisineTypes)
		sb.WriteByte(' ')
		sb.WriteString(r.DietaryTags)
		sb.WriteByte(' ')
		sb.WriteString(r.Description)
		sb.WriteString(fmt.Sprintf(" price_tier_%d", r.PriceTier))
		for _, m := range r.MenuItems {
			sb.WriteByte(' ')
			sb.WriteString(m.Name)
			sb.WriteByte(' ')
			sb.WriteString(m.DietaryTags)
		}
		tokens := tokenize(sb.String())
		docs[r.ID] = tokens
		seen := make(map[string]bool)
		for _, t := range tokens {
			if !seen[t] {
				df[t]++
				seen[t] = true
			}
		}
	}

	// Compute TF-IDF vector per restaurant
	nDocs := float64(len(restaurants))
	tfidf := make(map[uint]map[string]float64, len(restaurants))
	for _, r := range restaurants {
		tokens := docs[r.ID]
		tf := make(map[string]int)
		for _, t := range tokens {
			tf[t]++
		}
		vec := make(map[string]float64, len(tf))
		total := float64(len(tokens))
		if total == 0 {
			total = 1
		}
		for term, count := range tf {
			idf := math.Log((1.0+nDocs)/(1.0+float64(df[term]))) + 1.0
			vec[term] = (float64(count) / total) * idf
		}
		tfidf[r.ID] = vec
	}

	// Build user profile vector from past orders, favorites, and interactions
	userVec := make(map[string]float64)
	orderedCounts := make(map[uint]int)
	dismissed := make(map[uint]bool)
	if userID > 0 {
		var orders []models.Order
		_ = s.db.WithContext(ctx).
			Where("customer_id = ? AND status NOT IN ?", userID, []string{"CANCELLED", "REJECTED"}).
			Order("created_at DESC").
			Limit(20).
			Find(&orders).Error

		for _, o := range orders {
			orderedCounts[o.RestaurantID]++
		}
		for restID, count := range orderedCounts {
			if vec, ok := tfidf[restID]; ok {
				weight := float64(count)
				for term, val := range vec {
					userVec[term] += val * weight
				}
			}
		}

		// Also include favorited restaurants with a strong weight (2.0)
		var favs []models.FavoriteRestaurant
		_ = s.db.WithContext(ctx).
			Where("user_id = ?", userID).
			Find(&favs).Error
		for _, f := range favs {
			if vec, ok := tfidf[f.RestaurantID]; ok {
				for term, val := range vec {
					userVec[term] += val * 2.0
				}
			}
		}

		// Also include explicit user interactions (click, order, rating, dismiss)
		var interactions []models.UserInteraction
		_ = s.db.WithContext(ctx).
			Where("user_id = ?", userID).
			Order("created_at DESC").
			Limit(50).
			Find(&interactions).Error
		for _, inter := range interactions {
			if inter.Type == models.InteractionDismiss {
				dismissed[inter.RestaurantID] = true
			}
			vec, ok := tfidf[inter.RestaurantID]
			if !ok {
				continue
			}
			var w float64
			switch inter.Type {
			case models.InteractionClick:
				w = 0.3
			case models.InteractionOrder:
				w = 1.0
			case models.InteractionRating:
				if inter.Value > 0 {
					w = (inter.Value / 5.0) * 1.5
				}
			case models.InteractionDismiss:
				w = -1.0
			}
			for term, val := range vec {
				userVec[term] += val * w
			}
		}
	}

	hasHistory := len(userVec) > 0
	results := make([]RecommendedRestaurant, 0, len(restaurants))
	for _, r := range restaurants {
		if dismissed[r.ID] {
			continue
		}
		var score float64
		reason := "Popular & highly rated"
		if hasHistory {
			sim := cosineSimilarity(userVec, tfidf[r.ID])
			ratingBoost := (r.AvgRating / 5.0) * 0.2
			score = sim*0.8 + ratingBoost
			if orderedCounts[r.ID] > 0 {
				reason = "Based on your past orders"
			} else if sim > 0.1 {
				reason = "Matches your taste profile"
			}
		} else {
			// Cold-start fallback: Bayesian rating + review volume
			score = (r.AvgRating / 5.0) * (1.0 - math.Exp(-float64(r.ReviewCount+1)/5.0))
		}
		r.MenuItems = nil
		results = append(results, RecommendedRestaurant{
			Restaurant:      r,
			SimilarityScore: math.Round(score*1000) / 1000,
			Reason:          reason,
		})
	}

	sort.Slice(results, func(i, j int) bool {
		return results[i].SimilarityScore > results[j].SimilarityScore
	})

	if len(results) > limit {
		results = results[:limit]
	}
	return results, nil
}

