package seed

import (
	"testing"

	"github.com/dineshkadel/backend/internal/models"
	"golang.org/x/crypto/bcrypt"
)

func TestNewAdminSeedUser_DevelopmentCredentials(t *testing.T) {
	user, err := newAdminSeedUser()
	if err != nil {
		t.Fatalf("newAdminSeedUser() error = %v", err)
	}

	if user.Email != adminSeedEmail || user.DisplayName != "admin" {
		t.Fatalf("unexpected seeded admin identity: email=%q name=%q", user.Email, user.DisplayName)
	}
	if len(user.Roles) != 1 || user.Roles[0] != models.RoleAdmin {
		t.Fatalf("unexpected seeded admin roles: %v", user.Roles)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(adminSeedPassword)); err != nil {
		t.Fatalf("seeded password hash does not match configured password: %v", err)
	}
	cost, err := bcrypt.Cost([]byte(user.PasswordHash))
	if err != nil {
		t.Fatalf("read seeded password hash cost: %v", err)
	}
	if cost < adminSeedBcryptCost {
		t.Fatalf("bcrypt cost = %d, want at least %d", cost, adminSeedBcryptCost)
	}
}
