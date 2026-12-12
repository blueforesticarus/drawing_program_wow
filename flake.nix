{
  description = "drawing program wow, a raster drawing and GIF animation editor";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs =
    { nixpkgs, ... }:
    let
      inherit (nixpkgs) lib;
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
        "x86_64-darwin"
      ];
      forEachSystem = make: lib.genAttrs systems (system: make nixpkgs.legacyPackages.${system});
      linuxLibraries = pkgs: [ pkgs.gtk3 pkgs.webkitgtk_4_1 ];
      iconPython = pkgs: pkgs.python3.withPackages (python: [ python.pillow ]);
      src = lib.fileset.toSource {
        root = ./.;
        fileset = lib.fileset.difference (lib.fileset.unions [ ./desktop ./dist ]) (
          lib.fileset.unions (map lib.fileset.maybeMissing [
            ./dist/downloads
            ./desktop/ui
            ./desktop/rsrc_windows_amd64.syso
          ])
        );
      };
    in
    {
      packages = forEachSystem (pkgs:
        let
          inherit (pkgs.stdenv.hostPlatform) isLinux isDarwin;
          desktop = pkgs.buildGo125Module {
            pname = "dp-wow";
            version = "2.2.4";
            inherit src;
            modRoot = "desktop";
            vendorHash = "sha256-Ry/1y9OKVRC3ajb4GBftKQ4RxqIG+E0xc4QzNwTij1k=";
            env.CGO_ENABLED = 0;
            preBuild = "bash stage-ui.sh";
            subPackages = [ "." ];
            ldflags = [ "-s" "-w" ];

            nativeBuildInputs = [ (iconPython pkgs) ] ++ lib.optionals isLinux [ pkgs.copyDesktopItems pkgs.wrapGAppsHook3 ];
            buildInputs = lib.optionals isLinux (linuxLibraries pkgs);
            desktopItems = lib.optionals isLinux [ (pkgs.makeDesktopItem {
              name = "dp-wow";
              desktopName = "drawing program wow";
              comment = "Draw and animate images";
              exec = "dp-wow";
              icon = "pixel-desk";
              categories = [ "Graphics" "RasterGraphics" ];
            }) ];

            postInstall = ''
              docs="$out/share/doc/dp-wow"
              install -Dm644 ../dist/third-party-notices.txt "$docs/third-party-notices.txt"
              tar -xOf ${pkgs.go_1_25.src} go/LICENSE > "$docs/go-license.txt"
              while IFS= read -r notice; do
                install -Dm644 "$notice" "$docs/$notice"
              done < <(find vendor -type f -iname 'license*')
            '' + lib.optionalString isLinux ''
              mv "$out/bin/desktop" "$out/bin/dp-wow"
              python3 -B -c 'import sys; from pathlib import Path; from package import install_linux_icons; install_linux_icons(Path(sys.argv[1]), Path(sys.argv[2]))' \
                ../dist/mark.png "$out"
            '' + lib.optionalString isDarwin ''
              bundle="$out/Applications/drawing program wow.app/Contents"
              mkdir -p "$bundle/MacOS" "$bundle/Resources"
              mv "$out/bin/desktop" "$bundle/MacOS/PixelDesk"
              ln -s "$bundle/MacOS/PixelDesk" "$out/bin/dp-wow"
              cp Info.plist "$bundle/Info.plist"
              python3 -B -c 'import sys; from pathlib import Path; from package import make_icns; make_icns(Path(sys.argv[1]), Path(sys.argv[2]))' \
                ../dist/mark.png "$bundle/Resources/PixelDesk.icns"
            '';
            preFixup = lib.optionalString isLinux ''
              gappsWrapperArgs+=(
                --prefix LD_LIBRARY_PATH : ${lib.makeLibraryPath (linuxLibraries pkgs)}
                --prefix PATH : ${lib.makeBinPath [ pkgs.xdg-utils ]}
              )
            '';

            meta = {
              description = "Raster drawing and GIF animation editor with a native desktop window";
              mainProgram = "dp-wow";
              platforms = systems;
            };
          };
        in
        { default = desktop; dp-wow = desktop; });

      devShells = forEachSystem (pkgs: {
        default = pkgs.mkShell ({
          packages = with pkgs; [ go_1_25 nodejs (iconPython pkgs) zip ]
            ++ lib.optionals stdenv.hostPlatform.isLinux [ dpkg xdg-utils ];
        } // lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
          LD_LIBRARY_PATH = lib.makeLibraryPath (linuxLibraries pkgs);
        });
      });
    };
}
