package handlers

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/dineshkadel/backend/internal/dto"
	appMiddleware "github.com/dineshkadel/backend/internal/middleware"
	"github.com/dineshkadel/backend/internal/models"
	"gorm.io/gorm"
)

type InteractionHandler struct {
	db *gorm.DB
}

func NewInteractionHandler(db *gorm.DB) *InteractionHandler {
	return &InteractionHandler{db: db}
}

type CreateInteractionRequest struct {
	RestaurantID uint    `json:"restaurant_id"`
	Type         string  `json:"type"`
	Value        float64 `json:"value"`
	Lat          float64 `json:"lat"`
	Lng          float64 `json:"lng"`
}

func (h *InteractionHandler) TrackInteraction(w http.ResponseWriter, r *http.Request) {
	userID, err := appMiddleware.GetUserID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "authentication required", err.Error())
		return
	}

	var req CreateInteractionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_JSON", "invalid request body", err.Error())
		return
	}
	if req.RestaurantID == 0 {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_INPUT", "restaurant_id is required", "")
		return
	}

	t := models.InteractionType(strings.ToLower(strings.TrimSpace(req.Type)))
	if t != models.InteractionClick && t != models.InteractionOrder && t != models.InteractionRating && t != models.InteractionDismiss {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_TYPE", "type must be click, order, rating, or dismiss", "")
		return
	}

	interaction := models.UserInteraction{
		UserID:       userID,
		RestaurantID: req.RestaurantID,
		Type:         t,
		Value:        req.Value,
		Lat:          req.Lat,
		Lng:          req.Lng,
		CreatedAt:    time.Now(),
	}
	if err := h.db.WithContext(r.Context()).Create(&interaction).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "CREATE_FAILED", "failed to record interaction", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusCreated, interaction, nil)
}

