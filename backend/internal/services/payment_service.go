package services

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/dineshkadel/backend/internal/dto"
	"github.com/dineshkadel/backend/internal/models"
	"github.com/dineshkadel/backend/internal/repository"
)

var (
	ErrPaymentNotAllowed    = errors.New("payment is only allowed once the restaurant has accepted the order")
	ErrAlreadyPaid          = errors.New("order has already been paid")
	ErrInvalidEsewaResponse = errors.New("invalid or tampered eSewa payment response")
)

type PaymentService interface {
	InitiateEsewaPayment(ctx context.Context, customerID, orderID uint) (*dto.InitiatePaymentResponse, error)
	VerifyEsewaPayment(ctx context.Context, encodedData string) (*dto.PaymentStatusResponse, error)
	SelectCashOnDelivery(ctx context.Context, customerID, orderID uint) (*dto.PaymentStatusResponse, error)
	GetPaymentStatus(ctx context.Context, customerID, orderID uint) (*dto.PaymentStatusResponse, error)
}

type paymentService struct {
	paymentRepo repository.PaymentRepository
	orderRepo   repository.OrderRepository
}

func NewPaymentService(paymentRepo repository.PaymentRepository, orderRepo repository.OrderRepository) PaymentService {
	return &paymentService{
		paymentRepo: paymentRepo,
		orderRepo:   orderRepo,
	}
}

func getEsewaConfig() (productCode, secretKey, paymentURL, successURL, failureURL string) {
	productCode = os.Getenv("ESEWA_PRODUCT_CODE")
	if productCode == "" {
		productCode = "EPAYTEST"
	}
	secretKey = os.Getenv("ESEWA_SECRET_KEY")
	if secretKey == "" {
		secretKey = "8gBm/:&EnhH.1/q"
	}
	paymentURL = os.Getenv("ESEWA_PAYMENT_URL")
	if paymentURL == "" {
		paymentURL = "https://rc-epay.esewa.com.np/api/epay/main/v2/form"
	}
	successURL = os.Getenv("ESEWA_SUCCESS_URL")
	if successURL == "" {
		successURL = "http://localhost:5173/payment/success"
	}
	failureURL = os.Getenv("ESEWA_FAILURE_URL")
	if failureURL == "" {
		failureURL = "http://localhost:5173/payment/failure"
	}
	return
}

func computeEsewaSignature(message, secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(message))
	return base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

// isPayableStatus returns true once the restaurant has accepted the order (and it isn't cancelled/rejected).
func isPayableStatus(status models.OrderStatus) bool {
	switch status {
	case models.OrderStatusAccepted,
		models.OrderStatusPreparing,
		models.OrderStatusReady,
		models.OrderStatusAssigned,
		models.OrderStatusPickedUp:
		return true
	default:
		return false
	}
}

func (s *paymentService) validateOrderForPayment(ctx context.Context, customerID, orderID uint) (*models.Order, error) {
	order, err := s.orderRepo.GetOrderByID(ctx, orderID)
	if err != nil {
		return nil, err
	}
	if order.UserID != customerID {
		return nil, ErrUnauthorizedOrderOp
	}
	if !isPayableStatus(order.Status) {
		return nil, ErrPaymentNotAllowed
	}
	existing, err := s.paymentRepo.GetByOrderID(ctx, orderID)
	if err == nil && existing.Status == models.PaymentStatusCompleted {
		return nil, ErrAlreadyPaid
	}
	return order, nil
}

func (s *paymentService) InitiateEsewaPayment(ctx context.Context, customerID, orderID uint) (*dto.InitiatePaymentResponse, error) {
	order, err := s.validateOrderForPayment(ctx, customerID, orderID)
	if err != nil {
		return nil, err
	}

	productCode, secretKey, paymentURL, successURL, failureURL := getEsewaConfig()

	txUUID := fmt.Sprintf("CHULO-%d-%d", order.ID, time.Now().UnixMilli())
	totalAmountStr := fmt.Sprintf("%.2f", order.Total)
	// Strip trailing .00 if exact integer? eSewa accepts decimal strings, keep consistent across amount + total_amount.
	// Using subtotal + delivery_fee + tax = total:
	amountStr := fmt.Sprintf("%.2f", order.Subtotal)
	taxStr := fmt.Sprintf("%.2f", order.Tax)
	deliveryStr := fmt.Sprintf("%.2f", order.DeliveryFee)

	signedFieldNames := "total_amount,transaction_uuid,product_code"
	message := fmt.Sprintf("total_amount=%s,transaction_uuid=%s,product_code=%s", totalAmountStr, txUUID, productCode)
	signature := computeEsewaSignature(message, secretKey)

	payment := &models.Payment{
		OrderID:         order.ID,
		UserID:          customerID,
		Amount:          order.Total,
		Method:          "ESEWA",
		Status:          models.PaymentStatusPending,
		TransactionUUID: txUUID,
		ProductCode:     productCode,
	}

	saved, err := s.paymentRepo.UpsertPayment(ctx, payment)
	if err != nil {
		return nil, err
	}

	return &dto.InitiatePaymentResponse{
		PaymentID: saved.ID,
		Form: dto.EsewaFormFields{
			Amount:                amountStr,
			TaxAmount:             taxStr,
			TotalAmount:           totalAmountStr,
			TransactionUUID:       txUUID,
			ProductCode:           productCode,
			ProductServiceCharge:  "0",
			ProductDeliveryCharge: deliveryStr,
			SuccessURL:            successURL,
			FailureURL:            failureURL,
			SignedFieldNames:      signedFieldNames,
			Signature:             signature,
			PaymentURL:            paymentURL,
		},
	}, nil
}

type esewaCallbackPayload struct {
	TransactionCode  string `json:"transaction_code"`
	Status           string `json:"status"`
	TotalAmount      string `json:"total_amount"`
	TransactionUUID  string `json:"transaction_uuid"`
	ProductCode      string `json:"product_code"`
	SignedFieldNames string `json:"signed_field_names"`
	Signature        string `json:"signature"`
}

func (s *paymentService) VerifyEsewaPayment(ctx context.Context, encodedData string) (*dto.PaymentStatusResponse, error) {
	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(encodedData))
	if err != nil {
		return nil, fmt.Errorf("%w: invalid base64 payload", ErrInvalidEsewaResponse)
	}

	var payloadMap map[string]any
	if err := json.Unmarshal(raw, &payloadMap); err != nil {
		return nil, fmt.Errorf("%w: invalid JSON payload", ErrInvalidEsewaResponse)
	}

	var payload esewaCallbackPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, fmt.Errorf("%w: malformed fields", ErrInvalidEsewaResponse)
	}

	if payload.TransactionUUID == "" || payload.SignedFieldNames == "" || payload.Signature == "" {
		return nil, fmt.Errorf("%w: missing required fields", ErrInvalidEsewaResponse)
	}

	_, secretKey, _, _, _ := getEsewaConfig()

	// Build message strictly from signed_field_names
	fields := strings.Split(payload.SignedFieldNames, ",")
	parts := make([]string, 0, len(fields))
	for _, f := range fields {
		f = strings.TrimSpace(f)
		val := fmt.Sprintf("%v", payloadMap[f])
		parts = append(parts, fmt.Sprintf("%s=%s", f, val))
	}
	expectedSig := computeEsewaSignature(strings.Join(parts, ","), secretKey)
	if !hmac.Equal([]byte(expectedSig), []byte(payload.Signature)) {
		return nil, fmt.Errorf("%w: signature mismatch", ErrInvalidEsewaResponse)
	}

	payment, err := s.paymentRepo.GetByTransactionUUID(ctx, payload.TransactionUUID)
	if err != nil {
		return nil, err
	}

	if strings.ToUpper(payload.Status) != "COMPLETE" {
		updated, err := s.paymentRepo.MarkFailed(ctx, payment.ID)
		if err != nil {
			return nil, err
		}
		return toPaymentStatusResponse(updated), nil
	}

	updated, err := s.paymentRepo.MarkCompleted(ctx, payment.ID, payload.TransactionCode, payload.TransactionCode)
	if err != nil {
		return nil, err
	}
	return toPaymentStatusResponse(updated), nil
}

func (s *paymentService) SelectCashOnDelivery(ctx context.Context, customerID, orderID uint) (*dto.PaymentStatusResponse, error) {
	order, err := s.validateOrderForPayment(ctx, customerID, orderID)
	if err != nil {
		return nil, err
	}

	txUUID := fmt.Sprintf("COD-%d-%d", order.ID, time.Now().UnixMilli())
	payment := &models.Payment{
		OrderID:         order.ID,
		UserID:          customerID,
		Amount:          order.Total,
		Method:          "COD",
		Status:          models.PaymentStatusPending,
		TransactionUUID: txUUID,
		ProductCode:     "COD",
	}

	saved, err := s.paymentRepo.UpsertPayment(ctx, payment)
	if err != nil {
		return nil, err
	}
	return toPaymentStatusResponse(saved), nil
}

func (s *paymentService) GetPaymentStatus(ctx context.Context, customerID, orderID uint) (*dto.PaymentStatusResponse, error) {
	order, err := s.orderRepo.GetOrderByID(ctx, orderID)
	if err != nil {
		return nil, err
	}
	if order.UserID != customerID {
		return nil, ErrUnauthorizedOrderOp
	}

	payment, err := s.paymentRepo.GetByOrderID(ctx, orderID)
	if err != nil {
		return nil, err
	}
	return toPaymentStatusResponse(payment), nil
}

func toPaymentStatusResponse(p *models.Payment) *dto.PaymentStatusResponse {
	return &dto.PaymentStatusResponse{
		PaymentID:       p.ID,
		OrderID:         p.OrderID,
		Amount:          p.Amount,
		Status:          p.Status,
		Method:          p.Method,
		TransactionUUID: p.TransactionUUID,
		TransactionCode: p.TransactionCode,
		PaidAt:          p.PaidAt,
		CreatedAt:       p.CreatedAt,
	}
}

