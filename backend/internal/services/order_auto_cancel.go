package services

import (
	"context"
	"log"
	"time"

	"github.com/dineshkadel/backend/internal/models"
	"gorm.io/gorm"
)

const orderAcceptTimeout = 10 * time.Minute

// StartAutoCancelWorker runs a background loop every minute that auto-rejects PLACED orders
// if the restaurant has not accepted them within 10 minutes (no admin verification needed).
func StartAutoCancelWorker(ctx context.Context, db *gorm.DB) {
	ticker := time.NewTicker(1 * time.Minute)
	go func() {
		defer ticker.Stop()
		// Run an initial sweep right after startup
		autoCancelStaleOrders(ctx, db)
		for {
			select {
			case <-ticker.C:
				autoCancelStaleOrders(ctx, db)
			case <-ctx.Done():
				return
			}
		}
	}()
	log.Println("Order auto-reject worker started (10m restaurant acceptance timeout)")
}

func autoCancelStaleOrders(ctx context.Context, db *gorm.DB) {
	cutoff := time.Now().UTC().Add(-orderAcceptTimeout)
	var staleOrders []models.Order
	if err := db.WithContext(ctx).
		Where("status = ? AND created_at < ?", models.OrderStatusPlaced, cutoff).
		Find(&staleOrders).Error; err != nil {
		log.Printf("autoRejectStaleOrders query error: %v", err)
		return
	}

	for _, order := range staleOrders {
		now := time.Now().UTC()
		err := db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
			res := tx.Model(&models.Order{}).
				Where("id = ? AND status = ?", order.ID, models.OrderStatusPlaced).
				Updates(map[string]any{
					"status":     models.OrderStatusRejected,
					"updated_at": now,
				})
			if res.Error != nil {
				return res.Error
			}
			if res.RowsAffected == 0 {
				return nil
			}
			history := models.OrderStatusHistory{
				OrderID:   order.ID,
				Status:    models.OrderStatusRejected,
				ChangedBy: 0,
				Role:      "system",
				Notes:     "Auto-rejected: restaurant did not accept within 10 minutes",
				CreatedAt: now,
			}
			return tx.Create(&history).Error
		})
		if err != nil {
			log.Printf("autoRejectStaleOrders failed for order #%d: %v", order.ID, err)
		} else {
			log.Printf("Auto-rejected stale order #%d (placed at %s)", order.ID, order.CreatedAt.Format(time.RFC3339))
		}
	}
}

