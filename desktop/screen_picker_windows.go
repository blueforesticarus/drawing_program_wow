package main

import (
	"context"
	"errors"
	"fmt"
	"runtime"
	"syscall"
	"unsafe"
)

type screenPoint struct{ X, Y int32 }

type screenMessage struct {
	Window         uintptr
	ID             uint32
	WParam, LParam uintptr
	Time           uint32
	Point          screenPoint
	Private        uint32
}

type pickerWindowClass struct {
	Style                         uint32
	Procedure                     uintptr
	ClassExtra, WindowExtra       int32
	Instance, Icon, Cursor, Brush uintptr
	Menu, Name                    *uint16
}

func sampleScreen(ctx context.Context) (string, error) {
	const (
		wmClose       = 0x0010
		wmKeyDown     = 0x0100
		wmLeftDown    = 0x0201
		wmRightDown   = 0x0204
		vkEscape      = 0x1b
		virtualLeft   = 76
		virtualTop    = 77
		virtualWidth  = 78
		virtualHeight = 79
		// Capture clicks on every monitor without visibly covering its content.
		pickerStyle = 0x00080000 | 0x00000080 | 0x00000008 // layered, tool window, topmost
		popupStyle  = 0x80000000
	)
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	user := syscall.NewLazyDLL("user32.dll")
	setDPI := user.NewProc("SetThreadDpiAwarenessContext")
	if setDPI.Find() == nil {
		previous, _, _ := setDPI.Call(^uintptr(3)) // Per-monitor aware v2.
		if previous != 0 {
			defer setDPI.Call(previous)
		}
	}
	instance, _, _ := syscall.NewLazyDLL("kernel32.dll").NewProc("GetModuleHandleW").Call(0)
	cursor, _, _ := user.NewProc("LoadCursorW").Call(0, 32515) // IDC_CROSS
	name, _ := syscall.UTF16PtrFromString("DrawingProgramWowScreenPicker")
	class := pickerWindowClass{Procedure: user.NewProc("DefWindowProcW").Addr(), Instance: instance, Cursor: cursor, Name: name}
	if registered, _, err := user.NewProc("RegisterClassW").Call(uintptr(unsafe.Pointer(&class))); registered == 0 {
		return "", err
	}
	defer user.NewProc("UnregisterClassW").Call(uintptr(unsafe.Pointer(name)), instance)
	metric := user.NewProc("GetSystemMetrics")
	x, _, _ := metric.Call(virtualLeft)
	y, _, _ := metric.Call(virtualTop)
	width, _, _ := metric.Call(virtualWidth)
	height, _, _ := metric.Call(virtualHeight)
	window, _, err := user.NewProc("CreateWindowExW").Call(pickerStyle, uintptr(unsafe.Pointer(name)), 0, popupStyle, x, y, width, height, 0, 0, instance, 0)
	if window == 0 {
		return "", err
	}
	defer user.NewProc("DestroyWindow").Call(window)
	if layered, _, err := user.NewProc("SetLayeredWindowAttributes").Call(window, 0, 1, 2); layered == 0 {
		return "", err
	}
	show := user.NewProc("ShowWindow")
	show.Call(window, 5)
	user.NewProc("SetForegroundWindow").Call(window)
	user.NewProc("SetFocus").Call(window)
	// Wake the message loop when the WebView cancels the request.
	done, stopped := make(chan struct{}), make(chan struct{})
	go func() {
		defer close(stopped)
		select {
		case <-ctx.Done():
			user.NewProc("PostMessageW").Call(window, wmClose, 0, 0)
		case <-done:
		}
	}()
	defer func() { close(done); <-stopped }()
	getMessage := user.NewProc("GetMessageW")
	translate := user.NewProc("TranslateMessage")
	dispatch := user.NewProc("DispatchMessageW")
	var message screenMessage
	for {
		status, _, err := getMessage.Call(uintptr(unsafe.Pointer(&message)), window, 0, 0)
		if int32(status) < 0 {
			return "", err
		}
		if status == 0 || message.ID == wmClose || message.ID == wmRightDown || message.ID == wmKeyDown && message.WParam == vkEscape {
			return "", errPickCanceled
		}
		if message.ID == wmLeftDown {
			return readWindowsPixel(user, show, window, message.Point)
		}
		translate.Call(uintptr(unsafe.Pointer(&message)))
		dispatch.Call(uintptr(unsafe.Pointer(&message)))
	}
}

func readWindowsPixel(user *syscall.LazyDLL, show *syscall.LazyProc, window uintptr, point screenPoint) (string, error) {
	show.Call(window, 0)
	flush := syscall.NewLazyDLL("dwmapi.dll").NewProc("DwmFlush")
	if flush.Find() == nil {
		flush.Call()
	}
	device, _, err := user.NewProc("GetDC").Call(0)
	if device == 0 {
		return "", err
	}
	defer user.NewProc("ReleaseDC").Call(0, device)
	pixel, _, _ := syscall.NewLazyDLL("gdi32.dll").NewProc("GetPixel").Call(device, uintptr(point.X), uintptr(point.Y))
	if uint32(pixel) == 0xffffffff {
		return "", errors.New("could not read the selected pixel")
	}
	return fmt.Sprintf("#%02x%02x%02x", uint8(pixel), uint8(pixel>>8), uint8(pixel>>16)), nil
}
