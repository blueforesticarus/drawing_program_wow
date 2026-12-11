package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"

	"github.com/ebitengine/purego"
)

func init()                    { runtime.LockOSThread() }
func showError(message string) { fmt.Fprintln(os.Stderr, message) }

func runWindow(url string) error {
	libraries := []string{"libgtk-3.so.0", "libwebkit2gtk-4.1.so.0"}
	handles := make([]uintptr, len(libraries))
	for i, name := range libraries {
		handle, err := purego.Dlopen(name, purego.RTLD_GLOBAL|purego.RTLD_NOW)
		if err != nil {
			return fmt.Errorf("drawing program wow needs GTK 3 and WebKitGTK 4.1: %w", err)
		}
		handles[i] = handle
	}
	gtk, webkit := handles[0], handles[1]
	var (
		gtkInit            func(uintptr, uintptr) int32
		windowNew          func(int32) uintptr
		setTitle           func(uintptr, string)
		setIconName        func(uintptr, string)
		setDefaultSize     func(uintptr, int32, int32)
		containerAdd       func(uintptr, uintptr)
		showAll            func(uintptr)
		gtkMain            func()
		gtkQuit            func()
		signalConnect      func(uintptr, string, uintptr, uintptr, uintptr, uint32) uint64
		setProgramName     func(string)
		dataManagerNew     func(string, string, string, string, uintptr) uintptr
		contextWithManager func(uintptr) uintptr
		viewWithContext    func(uintptr) uintptr
		loadURI            func(uintptr, string)
	)
	purego.RegisterLibFunc(&gtkInit, gtk, "gtk_init_check")
	purego.RegisterLibFunc(&windowNew, gtk, "gtk_window_new")
	purego.RegisterLibFunc(&setTitle, gtk, "gtk_window_set_title")
	purego.RegisterLibFunc(&setIconName, gtk, "gtk_window_set_icon_name")
	purego.RegisterLibFunc(&setDefaultSize, gtk, "gtk_window_set_default_size")
	purego.RegisterLibFunc(&containerAdd, gtk, "gtk_container_add")
	purego.RegisterLibFunc(&showAll, gtk, "gtk_widget_show_all")
	purego.RegisterLibFunc(&gtkMain, gtk, "gtk_main")
	purego.RegisterLibFunc(&gtkQuit, gtk, "gtk_main_quit")
	purego.RegisterLibFunc(&signalConnect, gtk, "g_signal_connect_data")
	purego.RegisterLibFunc(&setProgramName, gtk, "g_set_prgname")
	purego.RegisterLibFunc(&dataManagerNew, webkit, "webkit_website_data_manager_new")
	purego.RegisterLibFunc(&contextWithManager, webkit, "webkit_web_context_new_with_website_data_manager")
	purego.RegisterLibFunc(&viewWithContext, webkit, "webkit_web_view_new_with_context")
	purego.RegisterLibFunc(&loadURI, webkit, "webkit_web_view_load_uri")

	setProgramName("pixel-desk")
	if gtkInit(0, 0) == 0 {
		return errors.New("drawing program wow could not connect to the graphical desktop.")
	}
	config, err := os.UserConfigDir()
	if err != nil {
		return err
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	manager := dataManagerNew("base-data-directory", filepath.Join(config, "pixel-desk"), "base-cache-directory", filepath.Join(cache, "pixel-desk"), 0)
	context := contextWithManager(manager)
	view := viewWithContext(context)
	window := windowNew(0)
	if view == 0 || window == 0 {
		return errors.New("Could not start WebKitGTK.")
	}
	signalConnect(window, "destroy", purego.NewCallback(func(_, _ uintptr) { gtkQuit() }), 0, 0, 0)
	setTitle(window, "drawing program wow")
	setIconName(window, "pixel-desk")
	setDefaultSize(window, 1150, 780)
	containerAdd(window, view)
	loadURI(view, url)
	showAll(window)
	gtkMain()
	return nil
}
