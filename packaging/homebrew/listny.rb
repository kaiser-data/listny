# Homebrew cask for Listny. It belongs in a tap repository (now
# github.com/kaiser-data/homebrew-tap, file Casks/listny.rb), not in this one.
# After each release: copy it there and set `version` and the two sha256 values from SHA256SUMS.txt.
cask "listny" do
  version "0.2.1"

  on_arm do
    sha256 "da4ab66d032fccc8874139523e363511df04de39681e481982325d610295258f"

    url "https://github.com/kaiser-data/listny/releases/download/v#{version}/Listny-#{version}-arm64.dmg"
  end
  on_intel do
    sha256 "36c032636595f202b08e29b6657006df4ac59e5a174569844b7bf4219a2ee503"

    url "https://github.com/kaiser-data/listny/releases/download/v#{version}/Listny-#{version}-x64.dmg"
  end

  name "Listny"
  desc "Voice dictation for any app with your own speech-to-text key"
  homepage "https://github.com/kaiser-data/listny"

  depends_on macos: :ventura

  app "Listny.app"

  # Listny is not notarized by Apple yet, so macOS would refuse to open the downloaded app.
  postflight_steps do
    run "/usr/bin/xattr", args: ["-dr", "com.apple.quarantine", "{{appdir}}/Listny.app"]
  end

  zap trash: [
    "~/Library/Application Support/listny",
    "~/Library/Logs/listny",
  ]
end
