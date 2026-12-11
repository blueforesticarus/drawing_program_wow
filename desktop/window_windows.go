package main

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"syscall"
	"unsafe"

	webview "github.com/jchv/go-webview2"
)

func init() { runtime.LockOSThread() }

func showError(message string) {
	user32 := syscall.NewLazyDLL("user32.dll")
	caption, _ := syscall.UTF16PtrFromString("drawing program wow")
	text, _ := syscall.UTF16PtrFromString(message)
	user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(text)), uintptr(unsafe.Pointer(caption)), 0x10)
}

func runWindow(url string) error {
	dir, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	window := webview.NewWithOptions(webview.WebViewOptions{
		DataPath: filepath.Join(dir, "Pixel Desk", "WebView2"),
		WindowOptions: webview.WindowOptions{
			Title: "drawing program wow", Width: 1150, Height: 780, Center: true, IconId: 101,
		},
	})
	if window == nil {
		return errors.New("Could not start Microsoft Edge WebView2. Install the WebView2 Evergreen Runtime and reopen drawing program wow.")
	}
	defer window.Destroy()
	window.Navigate(url)
	window.Run()
	return nil
}
