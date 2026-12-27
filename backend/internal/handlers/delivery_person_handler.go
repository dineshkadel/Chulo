package handlers

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/dineshkadel/backend/internal/dto"
	appMiddleware "github.com/dineshkadel/backend/internal/middleware"
	"github.com/dineshkadel/backend/internal/models"
	"github.com/go-chi/chi/v5"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type DeliveryPersonHandler struct {
	db        *gorm.DB
	jwtSecret string
}

func NewDeliveryPersonHandler(db *gorm.DB, jwtSecret string) *DeliveryPersonHandler {
	return &DeliveryPersonHandler{db: db, jwtSecret: jwtSecret}
}

type UpdateDeliveryDetailsRequest struct {
	VehicleType       string `json:"vehicle_type"`
	LicensePlate      string `json:"license_plate"`
	LicenseNumber     string `json:"license_number"`
	CitizenshipNumber string `json:"citizenship_number"`
	ProfilePhotoURL   string `json:"profile_photo_url"`
	LicenseImageURL   string `json:"license_image_url"`
}

type VerifyDeliveryPersonRequest struct {
	Status          string `json:"status"` // APPROVED or REJECTED
	RejectionReason string `json:"rejection_reason"`
}

type AdminDeliveryPersonItem struct {
	ID                 uint   `json:"id"`
	UserID             uint   `json:"user_id"`
	DisplayName        string `json:"display_name"`
	Email              string `json:"email"`
	Phone              string `json:"phone"`
	Status             string `json:"status"`
	VehicleType        string `json:"vehicle_type"`
	LicensePlate       string `json:"license_plate"`
	LicenseNumber      string `json:"license_number"`
	CitizenshipNumber  string `json:"citizenship_number"`
	ProfilePhotoURL    string `json:"profile_photo_url"`
	LicenseImageURL    string `json:"license_image_url"`
	IsVerified         bool   `json:"is_verified"`
	IsActive           bool   `json:"is_active"`
	VerificationStatus string `json:"verification_status"`
	RejectionReason    string `json:"rejection_reason"`
	TotalDeliveries    int    `json:"total_deliveries"`
	CreatedAt          string `json:"created_at"`
}

// UpdateMyDetails lets a delivery person submit or update their bike/license/photo details for admin verification.
func (h *DeliveryPersonHandler) UpdateMyDetails(w http.ResponseWriter, r *http.Request) {
	dpID, err := appMiddleware.GetDeliveryPersonID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "delivery person authentication required", err.Error())
		return
	}

	var req UpdateDeliveryDetailsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_JSON", "invalid request body", err.Error())
		return
	}

	var dp models.DeliveryPerson
	if err := h.db.WithContext(r.Context()).First(&dp, dpID).Error; err != nil {
		dto.WriteError(w, http.StatusNotFound, "NOT_FOUND", "delivery person not found", err.Error())
		return
	}

	vt := strings.ToUpper(strings.TrimSpace(req.VehicleType))
	if vt == "BIKE" || vt == "SCOOTER" || vt == "BICYCLE" {
		dp.VehicleType = models.VehicleType(vt)
	}
	dp.LicensePlate = strings.TrimSpace(req.LicensePlate)
	dp.LicenseNumber = strings.TrimSpace(req.LicenseNumber)
	dp.CitizenshipNumber = strings.TrimSpace(req.CitizenshipNumber)
	dp.ProfilePhotoURL = strings.TrimSpace(req.ProfilePhotoURL)
	dp.LicenseImageURL = strings.TrimSpace(req.LicenseImageURL)
	dp.VerificationStatus = "PENDING"
	dp.IsVerified = false
	dp.RejectionReason = ""

	if err := h.db.WithContext(r.Context()).Save(&dp).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "UPDATE_FAILED", "failed to save delivery details", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, dp, nil)
}

// AdminListDeliveryPersons returns all delivery persons with user info for admin verification.
func (h *DeliveryPersonHandler) AdminListDeliveryPersons(w http.ResponseWriter, r *http.Request) {
	statusFilter := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("status")))

	var rows []models.DeliveryPerson
	q := h.db.WithContext(r.Context()).Preload("User").Order("created_at DESC")
	if statusFilter == "PENDING" || statusFilter == "APPROVED" || statusFilter == "REJECTED" {
		q = q.Where("verification_status = ?", statusFilter)
	}
	if err := q.Find(&rows).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "FETCH_FAILED", "failed to load delivery persons", err.Error())
		return
	}

	items := make([]AdminDeliveryPersonItem, 0, len(rows))
	for _, dp := range rows {
		items = append(items, AdminDeliveryPersonItem{
			ID:                 dp.ID,
			UserID:             dp.UserID,
			DisplayName:        dp.User.DisplayName,
			Email:              dp.User.Email,
			Phone:              dp.User.Phone,
			Status:             string(dp.Status),
			VehicleType:        string(dp.VehicleType),
			LicensePlate:       dp.LicensePlate,
			LicenseNumber:      dp.LicenseNumber,
			CitizenshipNumber:  dp.CitizenshipNumber,
			ProfilePhotoURL:    dp.ProfilePhotoURL,
			LicenseImageURL:    dp.LicenseImageURL,
			IsVerified:         dp.IsVerified,
			IsActive:           dp.IsActive,
			VerificationStatus: dp.VerificationStatus,
			RejectionReason:    dp.RejectionReason,
			TotalDeliveries:    dp.TotalDeliveries,
			CreatedAt:          dp.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
		})
	}

	dto.WriteJSON(w, http.StatusOK, map[string]any{
		"delivery_persons": items,
		"total":            len(items),
	}, nil)
}

// AdminVerifyDeliveryPerson approves or rejects a delivery person application.
func (h *DeliveryPersonHandler) AdminVerifyDeliveryPerson(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_ID", "invalid delivery person id", err.Error())
		return
	}

	var req VerifyDeliveryPersonRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_JSON", "invalid request body", err.Error())
		return
	}

	targetStatus := strings.ToUpper(strings.TrimSpace(req.Status))
	if targetStatus != "APPROVED" && targetStatus != "REJECTED" {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_STATUS", "status must be APPROVED or REJECTED", "")
		return
	}

	var dp models.DeliveryPerson
	if err := h.db.WithContext(r.Context()).First(&dp, uint(id)).Error; err != nil {
		dto.WriteError(w, http.StatusNotFound, "NOT_FOUND", "delivery person not found", err.Error())
		return
	}

	dp.VerificationStatus = targetStatus
	dp.IsVerified = (targetStatus == "APPROVED")
	if targetStatus == "REJECTED" {
		dp.RejectionReason = strings.TrimSpace(req.RejectionReason)
	} else {
		dp.RejectionReason = ""
	}

	if err := h.db.WithContext(r.Context()).Save(&dp).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "UPDATE_FAILED", "failed to update verification status", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, dp, nil)
}

type AdminCreateDeliveryPersonRequest struct {
	DisplayName       string `json:"display_name"`
	Email             string `json:"email"`
	Password          string `json:"password"`
	Phone             string `json:"phone"`
	VehicleType       string `json:"vehicle_type"`
	LicensePlate      string `json:"license_plate"`
	LicenseNumber     string `json:"license_number"`
	CitizenshipNumber string `json:"citizenship_number"`
}

func (h *DeliveryPersonHandler) AdminCreateDeliveryPerson(w http.ResponseWriter, r *http.Request) {
	var req AdminCreateDeliveryPersonRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_JSON", "invalid request body", err.Error())
		return
	}
	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || strings.TrimSpace(req.DisplayName) == "" {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_INPUT", "display_name and email are required", "")
		return
	}

	var user models.User
	err := h.db.WithContext(r.Context()).Where("email = ?", email).First(&user).Error
	if err == gorm.ErrRecordNotFound {
		pw := req.Password
		if pw == "" {
			pw = "Rider@1234"
		}
		hash, hashErr := bcrypt.GenerateFromPassword([]byte(pw), bcrypt.DefaultCost)
		if hashErr != nil {
			dto.WriteError(w, http.StatusInternalServerError, "HASH_FAILED", "failed to hash password", hashErr.Error())
			return
		}
		user = models.User{
			Email:        email,
			PasswordHash: string(hash),
			DisplayName:  strings.TrimSpace(req.DisplayName),
			Phone:        strings.TrimSpace(req.Phone),
		}
		if createErr := h.db.WithContext(r.Context()).Create(&user).Error; createErr != nil {
			dto.WriteError(w, http.StatusInternalServerError, "CREATE_USER_FAILED", "failed to create user", createErr.Error())
			return
		}
	} else if err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "DB_ERROR", "failed to lookup user", err.Error())
		return
	}

	vt := strings.ToUpper(strings.TrimSpace(req.VehicleType))
	if vt != "BIKE" && vt != "SCOOTER" && vt != "BICYCLE" {
		vt = "BIKE"
	}

	var existingDP models.DeliveryPerson
	if err := h.db.WithContext(r.Context()).Where("user_id = ?", user.ID).First(&existingDP).Error; err == nil {
		dto.WriteError(w, http.StatusConflict, "ALREADY_EXISTS", "this user is already registered as a delivery rider", "")
		return
	}

	pw := req.Password
	if pw == "" {
		pw = "Rider@1234"
	}
	dpHash, _ := bcrypt.GenerateFromPassword([]byte(pw), bcrypt.DefaultCost)

	if err := h.db.WithContext(r.Context()).Table("delivery_people").Create(map[string]any{
		"user_id":             user.ID,
		"email":               email,
		"password_hash":       string(dpHash),
		"full_name":           strings.TrimSpace(req.DisplayName),
		"phone":               strings.TrimSpace(req.Phone),
		"status":              models.DeliveryStatusOffline,
		"vehicle_type":        models.VehicleType(vt),
		"license_plate":       strings.TrimSpace(req.LicensePlate),
		"license_number":      strings.TrimSpace(req.LicenseNumber),
		"citizenship_number":  strings.TrimSpace(req.CitizenshipNumber),
		"is_verified":         true,
		"verification_status": "APPROVED",
		"is_active":           true,
	}).Error; err != nil {
		dto.WriteError(w, http.StatusBadRequest, "CREATE_FAILED", "failed to create delivery person", err.Error())
		return
	}

	var created models.DeliveryPerson
	_ = h.db.WithContext(r.Context()).Where("user_id = ?", user.ID).First(&created).Error
	dto.WriteJSON(w, http.StatusCreated, created, nil)
}

// ToggleMyOnlineStatus updates the authenticated rider's status between AVAILABLE and OFFLINE.
func (h *DeliveryPersonHandler) ToggleMyOnlineStatus(w http.ResponseWriter, r *http.Request) {
	dpID, err := appMiddleware.GetDeliveryPersonID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "delivery person authentication required", err.Error())
		return
	}

	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_JSON", "invalid request body", err.Error())
		return
	}

	var dp models.DeliveryPerson
	if err := h.db.WithContext(r.Context()).First(&dp, dpID).Error; err != nil {
		dto.WriteError(w, http.StatusNotFound, "NOT_FOUND", "delivery person not found", err.Error())
		return
	}

	next := strings.ToUpper(strings.TrimSpace(req.Status))
	if next == "AVAILABLE" || next == "ONLINE" {
		dp.Status = models.DeliveryStatusAvailable
	} else {
		dp.Status = models.DeliveryStatusOffline
	}

	if err := h.db.WithContext(r.Context()).Save(&dp).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "UPDATE_FAILED", "failed to update status", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, dp, nil)
}

type AdminUpdateDeliveryPersonRequest struct {
	DisplayName       string `json:"display_name"`
	Phone             string `json:"phone"`
	VehicleType       string `json:"vehicle_type"`
	LicensePlate      string `json:"license_plate"`
	LicenseNumber     string `json:"license_number"`
	CitizenshipNumber string `json:"citizenship_number"`
}

func (h *DeliveryPersonHandler) AdminUpdateDeliveryPerson(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 32)
	if err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_ID", "invalid delivery person id", err.Error())
		return
	}

	var req AdminUpdateDeliveryPersonRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_JSON", "invalid request body", err.Error())
		return
	}

	var dp models.DeliveryPerson
	if err := h.db.WithContext(r.Context()).Preload("User").First(&dp, uint(id)).Error; err != nil {
		dto.WriteError(w, http.StatusNotFound, "NOT_FOUND", "delivery person not found", err.Error())
		return
	}

	if strings.TrimSpace(req.DisplayName) != "" {
		dp.User.DisplayName = strings.TrimSpace(req.DisplayName)
	}
	if strings.TrimSpace(req.Phone) != "" {
		dp.User.Phone = strings.TrimSpace(req.Phone)
	}
	_ = h.db.WithContext(r.Context()).Save(&dp.User).Error

	vt := strings.ToUpper(strings.TrimSpace(req.VehicleType))
	if vt == "BIKE" || vt == "SCOOTER" || vt == "BICYCLE" {
		dp.VehicleType = models.VehicleType(vt)
	}
	dp.LicensePlate = strings.TrimSpace(req.LicensePlate)
	dp.LicenseNumber = strings.TrimSpace(req.LicenseNumber)
	dp.CitizenshipNumber = strings.TrimSpace(req.CitizenshipNumber)

	if err := h.db.WithContext(r.Context()).Save(&dp).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "UPDATE_FAILED", "failed to update delivery person", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, dp, nil)
}

func (h *DeliveryPersonHandler) AdminToggleSuspendDeliveryPerson(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 32)
	if err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_ID", "invalid delivery person id", err.Error())
		return
	}

	var dp models.DeliveryPerson
	if err := h.db.WithContext(r.Context()).First(&dp, uint(id)).Error; err != nil {
		dto.WriteError(w, http.StatusNotFound, "NOT_FOUND", "delivery person not found", err.Error())
		return
	}

	dp.IsActive = !dp.IsActive
	if err := h.db.WithContext(r.Context()).Save(&dp).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "UPDATE_FAILED", "failed to toggle suspend status", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, dp, nil)
}

func (h *DeliveryPersonHandler) AdminDeleteDeliveryPerson(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 32)
	if err != nil {
		dto.WriteError(w, http.StatusBadRequest, "INVALID_ID", "invalid delivery person id", err.Error())
		return
	}

	if err := h.db.WithContext(r.Context()).Delete(&models.DeliveryPerson{}, uint(id)).Error; err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "DELETE_FAILED", "failed to delete delivery person", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, map[string]any{"deleted": true}, nil)
}

// CheckIsRider checks whether the authenticated customer also has a DeliveryPerson profile.
func (h *DeliveryPersonHandler) CheckIsRider(w http.ResponseWriter, r *http.Request) {
	userID, err := appMiddleware.GetUserID(r.Context())
	if err != nil {
		dto.WriteJSON(w, http.StatusOK, map[string]any{"is_rider": false}, nil)
		return
	}

	var dp models.DeliveryPerson
	if err := h.db.WithContext(r.Context()).Where("user_id = ?", userID).First(&dp).Error; err != nil {
		dto.WriteJSON(w, http.StatusOK, map[string]any{"is_rider": false}, nil)
		return
	}

	dto.WriteJSON(w, http.StatusOK, map[string]any{
		"is_rider":            true,
		"verification_status": dp.VerificationStatus,
		"is_active":           dp.IsActive,
	}, nil)
}

// SwitchFromUser issues a delivery_person access & refresh token for an already-authenticated customer.
func (h *DeliveryPersonHandler) SwitchFromUser(w http.ResponseWriter, r *http.Request) {
	userID, err := appMiddleware.GetUserID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "customer authentication required", err.Error())
		return
	}

	var dp models.DeliveryPerson
	if err := h.db.WithContext(r.Context()).Where("user_id = ?", userID).First(&dp).Error; err != nil {
		dto.WriteError(w, http.StatusNotFound, "NOT_FOUND", "no delivery person profile found for this user", err.Error())
		return
	}

	now := time.Now()
	accessClaims := jwt.MapClaims{
		"delivery_person_id": dp.ID,
		"role":               "delivery_person",
		"token_type":         "access",
		"exp":                now.Add(24 * time.Hour).Unix(),
		"iat":                now.Unix(),
	}
	refreshClaims := jwt.MapClaims{
		"delivery_person_id": dp.ID,
		"role":               "delivery_person",
		"token_type":         "refresh",
		"exp":                now.Add(7 * 24 * time.Hour).Unix(),
		"iat":                now.Unix(),
	}

	accessTok, err := jwt.NewWithClaims(jwt.SigningMethodHS256, accessClaims).SignedString([]byte(h.jwtSecret))
	if err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "TOKEN_ERROR", "failed to sign access token", err.Error())
		return
	}
	refreshTok, err := jwt.NewWithClaims(jwt.SigningMethodHS256, refreshClaims).SignedString([]byte(h.jwtSecret))
	if err != nil {
		dto.WriteError(w, http.StatusInternalServerError, "TOKEN_ERROR", "failed to sign refresh token", err.Error())
		return
	}

	dto.WriteJSON(w, http.StatusOK, map[string]any{
		"access_token":    accessTok,
		"refresh_token":   refreshTok,
		"delivery_person": dp,
	}, nil)
}
