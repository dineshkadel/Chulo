package handlers

import (
	"net/http"
	"strconv"

	"github.com/dineshkadel/backend/internal/dto"
	appMiddleware "github.com/dineshkadel/backend/internal/middleware"
	"github.com/dineshkadel/backend/internal/models"
	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"
)

type FavoriteHandler struct {
	db *gorm.DB
}

func NewFavoriteHandler(db *gorm.DB) *FavoriteHandler {
	return &FavoriteHandler{db: db}
}

func (h *FavoriteHandler) ListFavorites(w http.ResponseWriter, r *http.Request) {
	userID, err := appMiddleware.GetUserID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "authentication required", err.Error())
		return
	}

	var favs []models.FavoriteRestaurant
	if err := h.db.WithContext(r.Context()).
		Where("user_id = ?", userID).
		Preload("Restaurant").
		Order("created_at DESC").
		Find(&favs).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "FETCH_FAILED", "failed to load favorites", err.Error())
		return
	}

	ids := make([]uint, 0, len(favs))
	restaurants := make([]models.Restaurant, 0, len(favs))
	for _, f := range favs {
		ids = append(ids, f.RestaurantID)
		if f.Restaurant.ID != 0 {
			restaurants = append(restaurants, f.Restaurant)
		}
	}

	dto.WriteJSON(w, http.StatusOK, map[string]any{
		"favorite_ids": ids,
		"restaurants":  restaurants,
	}, nil)
}

func (h *FavoriteHandler) ToggleFavorite(w http.ResponseWriter, r *http.Request) {
	userID, err := appMiddleware.GetUserID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "authentication required", err.Error())
		return
	}

	restID, err := strconv.ParseUint(chi.URLParam(r, "restaurantID"), 10, 32)
	if err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_ID", "invalid restaurant id", err.Error())
		return
	}

	var existing models.FavoriteRestaurant
	err = h.db.WithContext(r.Context()).
		Where("user_id = ? AND restaurant_id = ?", userID, uint(restID)).
		First(&existing).Error

	if err == nil {
		if delErr := h.db.WithContext(r.Context()).Delete(&existing).Error; delErr != nil {
			dto.WriteError(w, http.StatusInternalServerError, "DELETE_FAILED", "failed to remove favorite", delErr.Error())
			return
		}
		dto.WriteJSON(w, http.StatusOK, map[string]any{"is_favorite": false}, nil)
		return
	}

	if err != gorm.ErrRecordNotFound {
		dto.WriteError(w, http.StatusInternalServerError, "DB_ERROR", "failed to check favorite", err.Error())
		return
	}

	fav := models.FavoriteRestaurant{
		UserID:       userID,
		RestaurantID: uint(restID),
	}
	if createErr := h.db.WithContext(r.Context()).Create(&fav).Error; createErr != nil {
		dto.WriteError(w, http.StatusInternalServerError, "CREATE_FAILED", "failed to add favorite", createErr.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, map[string]any{"is_favorite": true}, nil)
}

