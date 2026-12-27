package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/dineshkadel/backend/internal/dto"
	"github.com/dineshkadel/backend/internal/models"
	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"
)

// AdminDashboardHandler exposes read models used by the operations console.
// These queries deliberately return database-backed aggregates rather than UI samples.
type AdminDashboardHandler struct{ db *gorm.DB }

type adminCategory struct {
	ID        uint   `json:"id"`
	Name      string `json:"name"`
	Image     string `json:"image,omitempty"`
	ItemCount int64  `json:"item_count"`
}
type adminMenuItem struct {
	ID             uint    `json:"id"`
	RestaurantID   uint    `json:"restaurant_id"`
	RestaurantName string  `json:"restaurant_name"`
	FoodCategoryID uint    `json:"food_category_id"`
	CategoryName   string  `json:"category_name"`
	Name           string  `json:"name"`
	Description    string  `json:"description,omitempty"`
	Price          float64 `json:"price"`
	ImageURL       string  `json:"image_url,omitempty"`
	IsAvailable    bool    `json:"is_available"`
}
type adminMenuItemRequest struct {
	RestaurantID   uint    `json:"restaurant_id"`
	FoodCategoryID uint    `json:"food_category_id"`
	Name           string  `json:"name"`
	Description    string  `json:"description"`
	Price          float64 `json:"price"`
	ImageURL       string  `json:"image_url"`
	IsAvailable    bool    `json:"is_available"`
}

func NewAdminDashboardHandler(db *gorm.DB) *AdminDashboardHandler {
	return &AdminDashboardHandler{db: db}
}

func (h *AdminDashboardHandler) ListCategories(w http.ResponseWriter, r *http.Request) {
	var categories []adminCategory
	err := h.db.WithContext(r.Context()).Model(&models.FoodCategory{}).Select("food_categories.id, food_categories.name, food_categories.image, COUNT(menu_items.id) AS item_count").Joins("LEFT JOIN menu_items ON menu_items.food_category_id = food_categories.id AND menu_items.deleted_at IS NULL").Group("food_categories.id").Order("food_categories.name ASC").Scan(&categories).Error
	if err != nil {
		dto.WriteError(w, 500, "CATEGORY_QUERY_FAILED", "Could not load categories", err.Error())
		return
	}
	dto.WriteJSON(w, http.StatusOK, categories, nil)
}

func (h *AdminDashboardHandler) ListAdminMenuItems(w http.ResponseWriter, r *http.Request) {
	var items []adminMenuItem
	query := h.adminMenuItemQuery(r).Order("menu_items.created_at DESC").Limit(200)
	if search := strings.TrimSpace(r.URL.Query().Get("search")); search != "" {
		query = query.Where("menu_items.name ILIKE ? OR restaurants.name ILIKE ? OR food_categories.name ILIKE ?", "%"+search+"%", "%"+search+"%", "%"+search+"%")
	}
	if err := query.Scan(&items).Error; err != nil {
		dto.WriteError(w, 500, "MENU_QUERY_FAILED", "Could not load menu items", err.Error())
		return
	}
	dto.WriteJSON(w, http.StatusOK, items, nil)
}

func (h *AdminDashboardHandler) CreateAdminMenuItem(w http.ResponseWriter, r *http.Request) {
	var req adminMenuItemRequest
	if !decodeAdminMenuItem(w, r, &req) {
		return
	}
	item := models.MenuItem{RestaurantID: req.RestaurantID, FoodCategoryID: req.FoodCategoryID, Name: strings.TrimSpace(req.Name), Description: strings.TrimSpace(req.Description), Price: req.Price, ImageURL: strings.TrimSpace(req.ImageURL), IsAvailable: req.IsAvailable}
	if err := h.db.WithContext(r.Context()).Create(&item).Error; err != nil {
		dto.WriteError(w, 500, "MENU_CREATE_FAILED", "Could not create menu item", err.Error())
		return
	}
	h.writeAdminMenuItem(w, r, http.StatusCreated, item.ID)
}
func (h *AdminDashboardHandler) UpdateAdminMenuItem(w http.ResponseWriter, r *http.Request) {
	id, ok := adminMenuItemID(w, r)
	if !ok {
		return
	}
	var req adminMenuItemRequest
	if !decodeAdminMenuItem(w, r, &req) {
		return
	}
	result := h.db.WithContext(r.Context()).Model(&models.MenuItem{}).Where("id = ?", id).Updates(map[string]any{"restaurant_id": req.RestaurantID, "food_category_id": req.FoodCategoryID, "name": strings.TrimSpace(req.Name), "description": strings.TrimSpace(req.Description), "price": req.Price, "image_url": strings.TrimSpace(req.ImageURL), "is_available": req.IsAvailable})
	if result.Error != nil {
		dto.WriteError(w, 500, "MENU_UPDATE_FAILED", "Could not update menu item", result.Error.Error())
		return
	}
	if result.RowsAffected == 0 {
		dto.WriteError(w, 404, "NOT_FOUND", "Menu item not found", "")
		return
	}
	h.writeAdminMenuItem(w, r, http.StatusOK, id)
}
func (h *AdminDashboardHandler) DeleteAdminMenuItem(w http.ResponseWriter, r *http.Request) {
	id, ok := adminMenuItemID(w, r)
	if !ok {
		return
	}
	result := h.db.WithContext(r.Context()).Delete(&models.MenuItem{}, id)
	if result.Error != nil {
		dto.WriteError(w, 500, "MENU_DELETE_FAILED", "Could not delete menu item", result.Error.Error())
		return
	}
	if result.RowsAffected == 0 {
		dto.WriteError(w, 404, "NOT_FOUND", "Menu item not found", "")
		return
	}
	dto.WriteJSON(w, http.StatusOK, map[string]string{"message": "Menu item deleted"}, nil)
}
func (h *AdminDashboardHandler) adminMenuItemQuery(r *http.Request) *gorm.DB {
	return h.db.WithContext(r.Context()).Model(&models.MenuItem{}).Select("menu_items.id, menu_items.restaurant_id, restaurants.name AS restaurant_name, menu_items.food_category_id, food_categories.name AS category_name, menu_items.name, menu_items.description, menu_items.price, menu_items.image_url, menu_items.is_available").Joins("JOIN restaurants ON restaurants.id = menu_items.restaurant_id").Joins("JOIN food_categories ON food_categories.id = menu_items.food_category_id")
}
func (h *AdminDashboardHandler) writeAdminMenuItem(w http.ResponseWriter, r *http.Request, status int, id uint) {
	var item adminMenuItem
	if err := h.adminMenuItemQuery(r).Where("menu_items.id = ?", id).Scan(&item).Error; err != nil {
		dto.WriteError(w, 500, "MENU_QUERY_FAILED", "Could not load menu item", err.Error())
		return
	}
	dto.WriteJSON(w, status, item, nil)
}
func decodeAdminMenuItem(w http.ResponseWriter, r *http.Request, req *adminMenuItemRequest) bool {
	if err := json.NewDecoder(r.Body).Decode(req); err != nil {
		dto.WriteError(w, 400, "MALFORMED_JSON", "Invalid request body", err.Error())
		return false
	}
	if req.RestaurantID == 0 || req.FoodCategoryID == 0 || len(strings.TrimSpace(req.Name)) < 2 || req.Price <= 0 {
		dto.WriteError(w, 400, "VALIDATION_ERROR", fmt.Sprintf("restaurant, category, name, and a positive price are required"), "")
		return false
	}
	return true
}
func adminMenuItemID(w http.ResponseWriter, r *http.Request) (uint, bool) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 32)
	if err != nil || id == 0 {
		dto.WriteError(w, 400, "INVALID_ID", "Invalid menu item ID", "")
		return 0, false
	}
	return uint(id), true
}

func (h *AdminDashboardHandler) Summary(w http.ResponseWriter, r *http.Request) {
	var totalRevenue float64
	var totalOrders, activeOrders, restaurants, activeRestaurants, customers, riders, activeRiders int64
	activeStatuses := []models.OrderStatus{
		models.OrderStatusPlaced,
		models.OrderStatusAccepted,
		models.OrderStatusPreparing,
		models.OrderStatusReady,
		models.OrderStatusAssigned,
		models.OrderStatusPickedUp,
	}
	h.db.WithContext(r.Context()).Model(&models.Order{}).Count(&totalOrders)
	// Delivered orders are complete, so active only includes orders still moving
	// through preparation or delivery.
	h.db.WithContext(r.Context()).Model(&models.Order{}).Where("status IN ?", activeStatuses).Count(&activeOrders)
	h.db.WithContext(r.Context()).Model(&models.Order{}).Where("status = ?", models.OrderStatusDelivered).Select("COALESCE(SUM(total), 0)").Scan(&totalRevenue)
	h.db.WithContext(r.Context()).Model(&models.Restaurant{}).Count(&restaurants)
	h.db.WithContext(r.Context()).Model(&models.Restaurant{}).Where("is_active = ?", true).Count(&activeRestaurants)
	h.db.WithContext(r.Context()).Model(&models.User{}).Where("roles @> ?", `["customer"]`).Count(&customers)
	h.db.WithContext(r.Context()).Model(&models.DeliveryPerson{}).Count(&riders)
	h.db.WithContext(r.Context()).Model(&models.DeliveryPerson{}).Where("is_active = ?", true).Count(&activeRiders)

	var recent []models.Order
	if err := h.db.WithContext(r.Context()).Preload("Restaurant").Preload("User").Order("created_at DESC").Limit(5).Find(&recent).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "DASHBOARD_QUERY_FAILED", "Could not load dashboard data", err.Error())
		return
	}

	var active []models.Order
	if err := h.db.WithContext(r.Context()).
		Preload("Restaurant").
		Preload("User").
		Preload("DeliveryPerson").
		Where("status IN ?", activeStatuses).
		Order("updated_at DESC").
		Limit(8).
		Find(&active).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "DASHBOARD_QUERY_FAILED", "Could not load active orders", err.Error())
		return
	}
	dto.WriteJSON(w, http.StatusOK, map[string]any{
		"total_revenue": totalRevenue, "total_orders": totalOrders, "active_orders": activeOrders,
		"restaurants": restaurants, "active_restaurants": activeRestaurants, "customers": customers,
		"riders": riders, "active_riders": activeRiders, "recent_orders": recent, "active_order_flow": active,
	}, nil)
}

func (h *AdminDashboardHandler) ListMenuItems(w http.ResponseWriter, r *http.Request) {
	search := r.URL.Query().Get("search")
	query := h.db.WithContext(r.Context()).Model(&models.MenuItem{}).Preload("Restaurant").Preload("FoodCategory").Order("menu_items.created_at DESC")
	if search != "" {
		query = query.Where("menu_items.name ILIKE ? OR restaurants.name ILIKE ?", "%"+search+"%", "%"+search+"%").Joins("JOIN restaurants ON restaurants.id = menu_items.restaurant_id")
	}
	var items []models.MenuItem
	if err := query.Limit(100).Find(&items).Error; err != nil {
		dto.WriteError(w, 500, "MENU_QUERY_FAILED", "Could not load menu items", err.Error())
		return
	}
	dto.WriteJSON(w, http.StatusOK, items, nil)
}

func (h *AdminDashboardHandler) ListReviews(w http.ResponseWriter, r *http.Request) {
	var reviews []models.Review
	if err := h.db.WithContext(r.Context()).Preload("User").Preload("Restaurant").Order("reviews.created_at DESC").Limit(100).Find(&reviews).Error; err != nil {
		dto.WriteError(w, 500, "REVIEW_QUERY_FAILED", "Could not load reviews", err.Error())
		return
	}
	dto.WriteJSON(w, http.StatusOK, reviews, nil)
}

func (h *AdminDashboardHandler) SetReviewVisibility(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 32)
	if err != nil {
		dto.WriteError(w, 400, "INVALID_ID", "Invalid review ID", "")
		return
	}
	var body struct {
		IsVisible bool `json:"is_visible"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		dto.WriteError(w, 400, "MALFORMED_JSON", "Invalid request body", err.Error())
		return
	}
	result := h.db.WithContext(r.Context()).Model(&models.Review{}).Where("id = ?", uint(id)).Update("is_visible", body.IsVisible)
	if result.Error != nil {
		dto.WriteError(w, 500, "REVIEW_UPDATE_FAILED", "Could not update review", result.Error.Error())
		return
	}
	if result.RowsAffected == 0 {
		dto.WriteError(w, 404, "NOT_FOUND", "Review not found", "")
		return
	}
	dto.WriteJSON(w, http.StatusOK, map[string]bool{"is_visible": body.IsVisible}, nil)
}
