"""Package the native binaries built from this checkout."""
import os
import shutil
import struct
import subprocess
import sys
from pathlib import Path


def universal_binary(intel, arm, target):
    slices = [(0x1000007, 3, intel.read_bytes()), (0x100000C, 0, arm.read_bytes())]
    boundary = 16384
    header = bytearray(struct.pack(">II", 0xCAFEBABE, len(slices)))
    offset = boundary
    for cpu, subtype, payload in slices:
        header.extend(struct.pack(">IIIII", cpu, subtype, offset, len(payload), 14))
        offset += (len(payload) + boundary - 1) // boundary * boundary
    with target.open("wb") as out:
        out.write(header)
        for _, _, payload in slices:
            out.write(bytes((-out.tell()) % boundary))
            out.write(payload)
    os.chmod(target, 0o755)


def make_icns(icon, target):
    chunks = []
    for pixels, kind in ((128, b"ic07"), (256, b"ic08"), (512, b"ic09"), (1024, b"ic10")):
        png = subprocess.check_output([
            "rsvg-convert", "-w", str(pixels), "-h", str(pixels), str(icon),
        ])
        chunks.append(struct.pack(">4sI", kind, 8 + len(png)) + png)
    output = b"".join(chunks)
    target.write_bytes(struct.pack(">4sI", b"icns", len(output) + 8) + output)


def package(build, dist):
    downloads = dist / "downloads"
    downloads.mkdir(exist_ok=True)
    stage = build / "package"
    stage.mkdir(exist_ok=True)
    icon = dist / "mark.svg"
    license_file = build / "THIRD-PARTY-NOTICES.txt"

    mac_stage = stage / "mac"
    app = mac_stage / "drawing program wow.app" / "Contents"
    (app / "MacOS").mkdir(parents=True, exist_ok=True)
    (app / "Resources").mkdir(exist_ok=True)
    universal_binary(build / "pixel-desk-darwin-amd64", build / "pixel-desk-darwin-arm64", app / "MacOS" / "PixelDesk")
    make_icns(icon, app / "Resources" / "PixelDesk.icns")
    shutil.copyfile(license_file, app / "Resources" / license_file.name)
    (app / "Info.plist").write_text("""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>drawing program wow</string>
<key>CFBundleDisplayName</key><string>drawing program wow</string>
<key>CFBundleIdentifier</key><string>studio.pixeldesk.desktop</string>
<key>CFBundleExecutable</key><string>PixelDesk</string>
<key>CFBundleIconFile</key><string>PixelDesk.icns</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>2.2.0</string>
<key>CFBundleVersion</key><string>5</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
""")
    (mac_stage / "Read me.txt").write_text(
        "drawing program wow for macOS 13 and later (Apple silicon and Intel).\n"
        "Unzip and open drawing program wow.app. macOS may flag this build because it is not notarized.\n"
    )
    zip_package(mac_stage, downloads / "dp-wow-macos.zip", "drawing program wow.app", "Read me.txt")

    win_stage = stage / "windows"
    win_stage.mkdir(exist_ok=True)
    shutil.copyfile(build / "pixel-desk-windows-amd64", win_stage / "dp-wow.exe")
    shutil.copyfile(license_file, win_stage / license_file.name)
    (win_stage / "Read me.txt").write_text(
        "drawing program wow for Windows x64. Extract the ZIP and launch dp-wow.exe.\n"
        "Requires the Microsoft Edge WebView2 Evergreen Runtime.\n"
        "Official runtime download: https://developer.microsoft.com/microsoft-edge/webview2/\n"
    )
    zip_package(win_stage, downloads / "dp-wow-windows-x64.zip", "dp-wow.exe", "Read me.txt", license_file.name)

    linux = stage / "linux"
    for directory in ["DEBIAN", "usr/bin", "usr/share/applications", "usr/share/icons/hicolor/scalable/apps", "usr/share/doc/pixel-desk"]:
        (linux / directory).mkdir(parents=True, exist_ok=True)
    shutil.copy2(build / "pixel-desk-linux-amd64", linux / "usr/bin/pixel-desk")
    shutil.copyfile(icon, linux / "usr/share/icons/hicolor/scalable/apps/pixel-desk.svg")
    shutil.copyfile(license_file, linux / "usr/share/doc/pixel-desk/copyright")
    (linux / "usr/share/applications/pixel-desk.desktop").write_text("""[Desktop Entry]
Type=Application
Name=drawing program wow
Comment=Draw and edit images
Exec=pixel-desk
Icon=pixel-desk
Terminal=false
Categories=Graphics;RasterGraphics;
""")
    (linux / "DEBIAN/control").write_text("""Package: pixel-desk
Version: 2.2.0
Section: graphics
Priority: optional
Architecture: amd64
Maintainer: drawing program wow
Depends: libwebkit2gtk-4.1-0, xdg-utils
Description: drawing program wow raster paint editor
 A local drawing application with themes and a drawing library.
""")
    for entry in [linux, *linux.rglob("*")]:
        entry.chmod(0o755 if entry.is_dir() or entry == linux / "usr/bin/pixel-desk" else 0o644)
    subprocess.run(["dpkg-deb", "--root-owner-group", "--build", str(linux), str(downloads / "dp-wow-linux-amd64.deb")], check=True)


def zip_package(directory, archive, *files):
    archive.unlink(missing_ok=True)
    subprocess.run(["zip", "-q", "-r", str(archive), *files], cwd=directory, check=True)


if __name__ == "__main__":
    package(Path(sys.argv[1]).absolute(), Path(sys.argv[2]).absolute())
