package main

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"time"
)

var errPickCanceled = errors.New("screen picker canceled")

func screenPickerHandler(token string) http.HandlerFunc {
	active := make(chan struct{}, 1)
	return func(w http.ResponseWriter, r *http.Request) {
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Pixel-Desk")), []byte(token)) != 1 {
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}
		select {
		case active <- struct{}{}:
			defer func() { <-active }()
		default:
			http.Error(w, "A screen picker is already open", http.StatusConflict)
			return
		}
		// The user may need longer than the server's normal write timeout to pick a color.
		_ = http.NewResponseController(w).SetWriteDeadline(time.Time{})
		color, err := sampleScreen(r.Context())
		switch {
		case errors.Is(err, errPickCanceled), errors.Is(err, context.Canceled):
			w.WriteHeader(http.StatusNoContent)
		case err != nil:
			http.Error(w, "Screen picker unavailable", http.StatusServiceUnavailable)
		default:
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			io.WriteString(w, color)
		}
	}
}

func screenColorHex(red, green, blue float64) string {
	byteValue := func(channel float64) uint8 {
		return uint8(math.Round(255 * math.Max(0, math.Min(1, channel))))
	}
	return fmt.Sprintf("#%02x%02x%02x", byteValue(red), byteValue(green), byteValue(blue))
}
