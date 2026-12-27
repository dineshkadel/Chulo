package handlers

import (
	"net/http"
	"strconv"

	"github.com/dineshkadel/backend/internal/dto"
	appMiddleware "github.com/dineshkadel/backend/internal/middleware"
	"github.com/dineshkadel/backend/internal/models"
	"github.com/dineshkadel/backend/internal/services"
	"gorm.io/gorm"
)

type RecommendationHandler struct {
	service *services.RecommendationService
	db      *gorm.DB
}

func NewRecommendationHandler(service *services.RecommendationService, db *gorm.DB) *RecommendationHandler {
	return &RecommendationHandler{service: service, db: db}
}

func (h *RecommendationHandler) GetRecommendations(w http.ResponseWriter, r *http.Request) {
	userID, _ := appMiddleware.GetUserID(r.Context())
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))

	recs, err := h.service.RecommendForUser(r.Context(), userID, limit)
	if err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "RECOMMEND_FAILED", "failed to compute recommendations", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, map[string]any{
		"recommendations": recs,
		"total":           len(recs),
	}, nil)
}

type PublicReviewItem struct {
	ID             uint   `json:"id"`
	CustomerName   string `json:"customer_name"`
	RestaurantName string `json:"restaurant_name"`
	RestaurantID   uint   `json:"restaurant_id"`
	Rating         int    `json:"rating"`
	Comment        string `json:"comment"`
	CreatedAt      string `json:"created_at"`
}

func (h *RecommendationHandler) ListPublicReviews(w http.ResponseWriter, r *http.Request) {
	var rows []models.Review
	if err := h.db.WithContext(r.Context()).
		Where("is_visible = ?", true).
		Preload("User").
		Preload("Restaurant").
		Order("created_at DESC").
		Limit(6).
		Find(&rows).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "FETCH_FAILED", "failed to load reviews", err.Error())
		return
	}

	items := make([]PublicReviewItem, 0, len(rows))
	for _, rv := range rows {
		items = append(items, PublicReviewItem{
			ID:             rv.ID,
			CustomerName:   rv.User.DisplayName,
			RestaurantName: rv.Restaurant.Name,
			RestaurantID:   rv.RestaurantID,
			Rating:         rv.Stars,
			Comment:        rv.Text,
			CreatedAt:      rv.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
		})
	}

	dto.WriteJSON(w, http.StatusOK, map[string]any{
		"reviews": items,
	}, nil)
}

