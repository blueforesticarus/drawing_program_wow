package main

import (
	"context"
	"errors"
	"sync/atomic"

	"github.com/ebitengine/purego/objc"
)

type macColorResult struct {
	color string
	err   error
}

var macPickerDelegate atomic.Uintptr
var macColorRequests = make(chan chan macColorResult, 1)
var macPickerActive atomic.Bool

func sampleScreen(ctx context.Context) (string, error) {
	delegate := objc.ID(macPickerDelegate.Load())
	if delegate == 0 || !macPickerActive.CompareAndSwap(false, true) {
		return "", errors.New("screen picker unavailable")
	}
	result := make(chan macColorResult, 1)
	macColorRequests <- result
	delegate.Send(sel("performSelectorOnMainThread:withObject:waitUntilDone:"), sel("sampleScreenColor:"), objc.ID(0), false)
	select {
	case picked := <-result:
		return picked.color, picked.err
	case <-ctx.Done():
		return "", ctx.Err()
	}
}

func showMacScreenPicker(_, _, _ objc.ID) {
	result := <-macColorRequests
	finish := func(color string, err error) {
		macPickerActive.Store(false)
		result <- macColorResult{color, err}
	}
	sampler := class("NSColorSampler").Send(sel("new"))
	if sampler == 0 {
		finish("", errors.New("NSColorSampler unavailable"))
		return
	}
	completed := objc.NewBlock(func(_ objc.Block, color objc.ID) {
		defer sampler.Send(sel("autorelease"))
		if color == 0 {
			finish("", errPickCanceled)
			return
		}
		rgb := color.Send(sel("colorUsingColorSpace:"), class("NSColorSpace").Send(sel("sRGBColorSpace")))
		if rgb == 0 {
			finish("", errors.New("screen color conversion failed"))
			return
		}
		var r, g, b, a float64
		rgb.Send(sel("getRed:green:blue:alpha:"), &r, &g, &b, &a)
		finish(screenColorHex(r, g, b), nil)
	})
	sampler.Send(sel("showSamplerWithSelectionHandler:"), completed)
	completed.Release()
}
