package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/dineshkadel/backend/internal/dto"
	"github.com/dineshkadel/backend/internal/middleware"
	"github.com/dineshkadel/backend/internal/repository"
	"github.com/dineshkadel/backend/internal/services"
	"github.com/go-chi/chi/v5"
)

type PaymentHandler struct {
	paymentService services.PaymentService
}

func NewPaymentHandler(paymentService services.PaymentService) *PaymentHandler {
	return &PaymentHandler{paymentService: paymentService}
}

func (h *PaymentHandler) InitiateEsewa(w http.ResponseWriter, r *http.Request) {
	customerID, err := middleware.GetUserID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Not authenticated", err.Error())
		return
	}

	var req dto.InitiatePaymentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "MALFORMED_JSON", "Invalid request body", err.Error())
		return
	}

	res, err := h.paymentService.InitiateEsewaPayment(r.Context(), customerID, req.OrderID)
	if err != nil {
		handlePaymentError(w, err)
		return
	}

	dto.WriteJSON(w, http.StatusOK, res, nil)
}

func (h *PaymentHandler) VerifyEsewa(w http.ResponseWriter, r *http.Request) {
	var req dto.VerifyEsewaRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "MALFORMED_JSON", "Invalid request body", err.Error())
		return
	}

	res, err := h.paymentService.VerifyEsewaPayment(r.Context(), req.Data)
	if err != nil {
		handlePaymentError(w, err)
		return
	}

	dto.WriteJSON(w, http.StatusOK, res, nil)
}

func (h *PaymentHandler) SelectCOD(w http.ResponseWriter, r *http.Request) {
	customerID, err := middleware.GetUserID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Not authenticated", err.Error())
		return
	}

	var req dto.InitiatePaymentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		dto.WriteError(w, http.StatusBadRequest, "MALFORMED_JSON", "Invalid request body", err.Error())
		return
	}

	res, err := h.paymentService.SelectCashOnDelivery(r.Context(), customerID, req.OrderID)
	if err != nil {
		handlePaymentError(w, err)
		return
	}

	dto.WriteJSON(w, http.StatusOK, res, nil)
}

func (h *PaymentHandler) GetPaymentStatus(w http.ResponseWriter, r *http.Request) {
	customerID, err := middleware.GetUserID(r.Context())
	if err != nil {
		dto.WriteError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Not authenticated", err.Error())
		return
	}

	orderIDStr := chi.URLParam(r, "orderID")
	orderID, err := strconv.ParseUint(orderIDStr, 10, 32)
	if err != nil {
		dto.WriteError(w, http.StatusBadRequest, "BAD_REQUEST", "Invalid order ID", "")
		return
	}

	res, err := h.paymentService.GetPaymentStatus(r.Context(), customerID, uint(orderID))
	if err != nil {
		handlePaymentError(w, err)
		return
	}

	dto.WriteJSON(w, http.StatusOK, res, nil)
}

func handlePaymentError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, repository.ErrOrderNotFound), errors.Is(err, repository.ErrPaymentNotFound):
		dto.WriteError(w, http.StatusNotFound, "NOT_FOUND", err.Error(), "")
	case errors.Is(err, services.ErrUnauthorizedOrderOp):
		dto.WriteError(w, http.StatusForbidden, "FORBIDDEN", err.Error(), "")
	case errors.Is(err, services.ErrPaymentNotAllowed),
		errors.Is(err, services.ErrAlreadyPaid),
		errors.Is(err, services.ErrInvalidEsewaResponse):
		dto.WriteError(w, http.StatusBadRequest, "PAYMENT_ERROR", err.Error(), "")
	default:
		dto.WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Payment processing failed", err.Error())
	}
}

