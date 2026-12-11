package main

import (
	"errors"
	"runtime"

	"github.com/ebitengine/purego"
	"github.com/ebitengine/purego/objc"
)

type point struct{ X, Y float64 }
type size struct{ Width, Height float64 }
type rect struct {
	Origin point
	Size   size
}

var sel = objc.RegisterName

func init() { runtime.LockOSThread() }

func class(name string) objc.ID { return objc.ID(objc.GetClass(name)) }
func str(value string) objc.ID {
	return class("NSString").Send(sel("stringWithUTF8String:"), value)
}

func showError(message string) {
	purego.Dlopen("/System/Library/Frameworks/AppKit.framework/AppKit", purego.RTLD_GLOBAL|purego.RTLD_NOW)
	app := class("NSApplication").Send(sel("sharedApplication"))
	app.Send(sel("setActivationPolicy:"), 0)
	alert := class("NSAlert").Send(sel("new"))
	alert.Send(sel("setMessageText:"), str("drawing program wow"))
	alert.Send(sel("setInformativeText:"), str(message))
	alert.Send(sel("runModal"))
}

func runWindow(url string) error {
	for _, path := range []string{
		"/System/Library/Frameworks/AppKit.framework/AppKit",
		"/System/Library/Frameworks/WebKit.framework/WebKit",
	} {
		if _, err := purego.Dlopen(path, purego.RTLD_GLOBAL|purego.RTLD_NOW); err != nil {
			return err
		}
	}
	pool := class("NSAutoreleasePool").Send(sel("new"))
	defer pool.Send(sel("drain"))

	app := class("NSApplication").Send(sel("sharedApplication"))
	app.Send(sel("setActivationPolicy:"), 0)
	delegateClass, err := objc.RegisterClass("PixelDeskAppDelegate", objc.GetClass("NSObject"), nil, nil, []objc.MethodDef{
		{Cmd: sel("applicationShouldTerminateAfterLastWindowClosed:"), Fn: func(_, _ objc.ID, _ objc.ID) bool { return true }},
		{Cmd: sel("sampleScreenColor:"), Fn: showMacScreenPicker},
		{Cmd: sel("webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:"), Fn: func(_, _ objc.ID, _, parameters, _ objc.ID, done objc.Block) {
			panel := class("NSOpenPanel").Send(sel("openPanel"))
			panel.Send(sel("setAllowsMultipleSelection:"), parameters.Send(sel("allowsMultipleSelection")))
			panel.Send(sel("setCanChooseDirectories:"), parameters.Send(sel("allowsDirectories")))
			panel.Send(sel("setCanChooseFiles:"), true)
			var paths objc.ID
			if panel.Send(sel("runModal")) == 1 {
				paths = panel.Send(sel("URLs"))
			}
			done.Invoke(paths)
		}},
	})
	if err != nil {
		return err
	}
	delegate := objc.ID(delegateClass).Send(sel("new"))
	macPickerDelegate.Store(uintptr(delegate))
	defer macPickerDelegate.Store(0)
	app.Send(sel("setDelegate:"), delegate)
	installMenu(app)

	windowFrame := rect{Size: size{Width: 1150, Height: 780}}
	window := class("NSWindow").Send(sel("alloc")).Send(sel("initWithContentRect:styleMask:backing:defer:"), windowFrame, 15, 2, false)
	config := class("WKWebViewConfiguration").Send(sel("new"))
	view := class("WKWebView").Send(sel("alloc")).Send(sel("initWithFrame:configuration:"), windowFrame, config)
	if window == 0 || view == 0 {
		return errors.New("Could not start the macOS WebKit view.")
	}
	view.Send(sel("setUIDelegate:"), delegate)
	window.Send(sel("setTitle:"), str("drawing program wow"))
	window.Send(sel("setReleasedWhenClosed:"), false)
	window.Send(sel("setContentView:"), view)
	window.Send(sel("center"))
	window.Send(sel("makeKeyAndOrderFront:"), objc.ID(0))
	location := class("NSURL").Send(sel("URLWithString:"), str(url))
	request := class("NSURLRequest").Send(sel("requestWithURL:"), location)
	view.Send(sel("loadRequest:"), request)
	app.Send(sel("activateIgnoringOtherApps:"), true)
	app.Send(sel("run"))
	return nil
}

func installMenu(app objc.ID) {
	menu := class("NSMenu").Send(sel("new"))
	newMenu := func(title string) objc.ID {
		item := class("NSMenuItem").Send(sel("new"))
		menu.Send(sel("addItem:"), item)
		sub := class("NSMenu").Send(sel("alloc")).Send(sel("initWithTitle:"), str(title))
		item.Send(sel("setSubmenu:"), sub)
		return sub
	}
	addItem := func(menu objc.ID, title, action, shortcut string) {
		menu.Send(sel("addItemWithTitle:action:keyEquivalent:"), str(title), sel(action), str(shortcut))
	}
	appMenu := newMenu("drawing program wow")
	addItem(appMenu, "Quit drawing program wow", "terminate:", "q")
	editMenu := newMenu("Edit")
	addItem(editMenu, "Cut", "cut:", "x")
	addItem(editMenu, "Copy", "copy:", "c")
	addItem(editMenu, "Paste", "paste:", "v")
	addItem(editMenu, "Select All", "selectAll:", "a")
	app.Send(sel("setMainMenu:"), menu)
}
