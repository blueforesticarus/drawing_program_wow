package main

import (
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

//go:embed ui
var bundle embed.FS

// A stable loopback origin keeps WebView storage reachable after app updates.
const listenAddress = "127.0.0.1:48737"

func main() {
	listener, err := net.Listen("tcp4", listenAddress)
	if err != nil {
		showError("drawing program wow is already open, or its local port is in use.")
		return
	}
	defer listener.Close()

	content, err := fs.Sub(bundle, "ui")
	if err != nil {
		showError(err.Error())
		return
	}
	var secret [24]byte
	if _, err := rand.Read(secret[:]); err != nil {
		showError(err.Error())
		return
	}
	token := fmt.Sprintf("%x", secret)
	index, err := fs.ReadFile(content, "index.html")
	if err != nil {
		showError(err.Error())
		return
	}
	page := strings.Replace(string(index), `<script src="app.js"`, `<script src="/__desktop/config.js"></script><script src="app.js"`, 1)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		io.WriteString(w, page)
	})
	mux.HandleFunc("GET /__desktop/config.js", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		fmt.Fprintf(w, "window.pixelDeskDesktop = %q;", token)
	})
	mux.HandleFunc("POST /__desktop/save", func(w http.ResponseWriter, r *http.Request) {
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Pixel-Desk")), []byte(token)) != 1 {
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}
		name, err := saveFile(r.URL.Query().Get("name"), http.MaxBytesReader(w, r.Body, 512<<20))
		if err != nil {
			http.Error(w, "Could not save file", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		io.WriteString(w, name)
	})
	mux.HandleFunc("POST /__desktop/download/{package}", func(w http.ResponseWriter, r *http.Request) {
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Pixel-Desk")), []byte(token)) != 1 {
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}
		target := r.PathValue("package")
		var url string
		switch target {
		case "dp-wow-macos.zip", "dp-wow-windows-x64.zip", "dp-wow-linux-amd64.deb":
			url = "https://pixel-desk-studio.surprisingspruce64.chatgpt.site/downloads/" + target
		case "source":
			url = "https://github.com/blueforesticarus/drawing_program_wow"
		default:
			http.NotFound(w, r)
			return
		}
		if err := openBrowser(url); err != nil {
			http.Error(w, "Could not open the browser", http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("POST /__desktop/pick-color", screenPickerHandler(token))
	mux.Handle("/", http.FileServerFS(content))
	server := &http.Server{
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Host != listenAddress || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
				http.Error(w, "Forbidden", http.StatusForbidden)
				return
			}
			if origin := r.Header.Get("Origin"); origin != "" && origin != "http://"+listenAddress {
				http.Error(w, "Forbidden", http.StatusForbidden)
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; font-src 'self' data: https:; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
			mux.ServeHTTP(w, r)
		}),
	}
	go func() {
		if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Print(err)
		}
	}()
	defer server.Close()
	if err := runWindow("http://" + listenAddress + "/"); err != nil {
		showError(err.Error())
	}
}

func openBrowser(url string) error {
	var command *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		command = exec.Command("open", url)
	case "windows":
		command = exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", url)
	default:
		command = exec.Command("xdg-open", url)
	}
	if err := command.Start(); err != nil {
		return err
	}
	go command.Wait()
	return nil
}

func saveFile(name string, body io.Reader) (string, error) {
	name = strings.Map(func(r rune) rune {
		if r < 32 || strings.ContainsRune(`<>:"/\|?*`, r) {
			return '_'
		}
		return r
	}, name)
	name = strings.Trim(name, " .")
	ext := filepath.Ext(name)
	switch strings.ToLower(ext) {
	case ".jpg", ".jpeg", ".gif", ".json", ".png", ".webp", ".svg":
	default:
		return "", errors.New("unsupported export type")
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	directory := filepath.Join(home, "Downloads")
	if err := os.MkdirAll(directory, 0755); err != nil {
		return "", err
	}
	base := strings.TrimSuffix(name, ext)
	for i := 0; i < 1000; i++ {
		candidate := name
		if i > 0 {
			candidate = fmt.Sprintf("%s (%d)%s", base, i, ext)
		}
		path := filepath.Join(directory, candidate)
		file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
		if errors.Is(err, os.ErrExist) {
			continue
		}
		if err != nil {
			return "", err
		}
		_, err = io.Copy(file, body)
		closeError := file.Close()
		if err != nil || closeError != nil {
			os.Remove(path)
			return "", errors.Join(err, closeError)
		}
		return candidate, nil
	}
	return "", errors.New("could not choose an unused file name")
}
