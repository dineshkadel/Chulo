package repository

import (
	"context"
	"errors"
	"time"

	"github.com/dineshkadel/backend/internal/models"
	"gorm.io/gorm"
)

var (
	ErrPaymentNotFound = errors.New("payment not found")
)

type PaymentRepository interface {
	UpsertPayment(ctx context.Context, payment *models.Payment) (*models.Payment, error)
	GetByOrderID(ctx context.Context, orderID uint) (*models.Payment, error)
	GetByTransactionUUID(ctx context.Context, txUUID string) (*models.Payment, error)
	MarkCompleted(ctx context.Context, paymentID uint, txCode, refID string) (*models.Payment, error)
	MarkFailed(ctx context.Context, paymentID uint) (*models.Payment, error)
}

type paymentRepository struct {
	db *gorm.DB
}

func NewPaymentRepository(db *gorm.DB) PaymentRepository {
	return &paymentRepository{db: db}
}

func (r *paymentRepository) UpsertPayment(ctx context.Context, payment *models.Payment) (*models.Payment, error) {
	var existing models.Payment
	err := r.db.WithContext(ctx).Where("order_id = ?", payment.OrderID).First(&existing).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			if err := r.db.WithContext(ctx).Create(payment).Error; err != nil {
				return nil, err
			}
			return payment, nil
		}
		return nil, err
	}

	// Update existing non-completed payment (allows retrying eSewa or switching between COD and eSewa)
	now := time.Now().UTC()
	updates := map[string]any{
		"amount":           payment.Amount,
		"method":           payment.Method,
		"status":           payment.Status,
		"transaction_uuid": payment.TransactionUUID,
		"product_code":     payment.ProductCode,
		"transaction_code": "",
		"ref_id":           "",
		"paid_at":          nil,
		"updated_at":       now,
	}
	if err := r.db.WithContext(ctx).Model(&existing).Updates(updates).Error; err != nil {
		return nil, err
	}
	return r.GetByOrderID(ctx, payment.OrderID)
}

func (r *paymentRepository) GetByOrderID(ctx context.Context, orderID uint) (*models.Payment, error) {
	var payment models.Payment
	if err := r.db.WithContext(ctx).Where("order_id = ?", orderID).First(&payment).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPaymentNotFound
		}
		return nil, err
	}
	return &payment, nil
}

func (r *paymentRepository) GetByTransactionUUID(ctx context.Context, txUUID string) (*models.Payment, error) {
	var payment models.Payment
	if err := r.db.WithContext(ctx).Where("transaction_uuid = ?", txUUID).First(&payment).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPaymentNotFound
		}
		return nil, err
	}
	return &payment, nil
}

func (r *paymentRepository) MarkCompleted(ctx context.Context, paymentID uint, txCode, refID string) (*models.Payment, error) {
	now := time.Now().UTC()
	if err := r.db.WithContext(ctx).Model(&models.Payment{}).Where("id = ?", paymentID).Updates(map[string]any{
		"status":           models.PaymentStatusCompleted,
		"transaction_code": txCode,
		"ref_id":           refID,
		"paid_at":          now,
		"updated_at":       now,
	}).Error; err != nil {
		return nil, err
	}
	var updated models.Payment
	if err := r.db.WithContext(ctx).First(&updated, paymentID).Error; err != nil {
		return nil, err
	}
	return &updated, nil
}

func (r *paymentRepository) MarkFailed(ctx context.Context, paymentID uint) (*models.Payment, error) {
	now := time.Now().UTC()
	if err := r.db.WithContext(ctx).Model(&models.Payment{}).Where("id = ?", paymentID).Updates(map[string]any{
		"status":     models.PaymentStatusFailed,
		"updated_at": now,
	}).Error; err != nil {
		return nil, err
	}
	var updated models.Payment
	if err := r.db.WithContext(ctx).First(&updated, paymentID).Error; err != nil {
		return nil, err
	}
	return &updated, nil
}

