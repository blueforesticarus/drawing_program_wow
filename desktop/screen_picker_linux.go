package main

import (
	"context"
	"errors"

	"github.com/godbus/dbus/v5"
)

func sampleScreen(ctx context.Context) (string, error) {
	const (
		service          = "org.freedesktop.portal.Desktop"
		portal           = "/org/freedesktop/portal/desktop"
		requestInterface = "org.freedesktop.portal.Request"
	)
	// A dedicated bus connection isolates requests and closes the portal prompt on cancellation.
	connection, err := dbus.ConnectSessionBus(dbus.WithContext(ctx))
	if err != nil {
		return "", err
	}
	defer connection.Close()
	responses := make(chan *dbus.Signal, 4)
	connection.Signal(responses)
	if err := connection.AddMatchSignalContext(ctx, dbus.WithMatchSender(service), dbus.WithMatchInterface(requestInterface), dbus.WithMatchMember("Response")); err != nil {
		return "", err
	}
	var request dbus.ObjectPath
	options := map[string]dbus.Variant{"handle_token": dbus.MakeVariant("dpwow_screen_color")}
	err = connection.Object(service, portal).CallWithContext(ctx, "org.freedesktop.portal.Screenshot.PickColor", 0, "", options).Store(&request)
	if err != nil {
		return "", err
	}
	for {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case signal, open := <-responses:
			if !open {
				return "", errors.New("screen picker disconnected")
			}
			if signal.Path != request || signal.Name != requestInterface+".Response" {
				continue
			}
			var status uint32
			var result map[string]dbus.Variant
			if err := dbus.Store(signal.Body, &status, &result); err != nil {
				return "", err
			}
			if status == 1 {
				return "", errPickCanceled
			}
			color, ok := result["color"]
			if status != 0 || !ok {
				return "", errors.New("screen picker returned no color")
			}
			var rgb struct{ Red, Green, Blue float64 }
			if err := color.Store(&rgb); err != nil {
				return "", err
			}
			return screenColorHex(rgb.Red, rgb.Green, rgb.Blue), nil
		}
	}
}
