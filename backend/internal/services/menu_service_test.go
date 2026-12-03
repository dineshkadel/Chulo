package services

import (
	"context"
	"testing"

	"github.com/dineshkadel/backend/internal/dto"
	"github.com/dineshkadel/backend/internal/models"
	"github.com/dineshkadel/backend/internal/repository"
)

type menuRepositoryStub struct {
	repository.MenuRepository
	item *models.MenuItem
}

func (r *menuRepositoryStub) CreateMenuItem(_ context.Context, item *models.MenuItem) error {
	r.item = item
	return nil
}

func (r *menuRepositoryStub) GetMenuItem(context.Context, uint, uint) (*models.MenuItem, error) {
	return r.item, nil
}

func TestCreateMenuItemFormatsDietaryTagsAsPostgresArray(t *testing.T) {
	tests := []struct {
		name        string
		dietaryTags string
		want        string
	}{
		{name: "missing tags", want: "{}"},
		{name: "provided tags", dietaryTags: "vegetarian, vegan", want: `{"vegetarian","vegan"}`},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			repo := &menuRepositoryStub{}
			service := NewMenuService(repo)

			_, err := service.CreateMenuItem(context.Background(), 1, dto.MenuItemRequest{
				FoodCategoryID: 1,
				Name:           "Vegetable momo",
				Price:          100,
				DietaryTags:    tt.dietaryTags,
			}, "")
			if err != nil {
				t.Fatalf("CreateMenuItem() error = %v", err)
			}
			if repo.item.DietaryTags != tt.want {
				t.Errorf("DietaryTags = %q, want %q", repo.item.DietaryTags, tt.want)
			}
		})
	}
}
