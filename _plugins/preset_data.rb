# frozen_string_literal: true

require "json"

# Load design/presets/*.json into site.data["presets"] so layouts can
# resolve a niche without copying the library into _data.
Jekyll::Hooks.register :site, :post_read do |site|
  dir = File.join(site.source, "design", "presets")
  presets = {}
  Dir.glob(File.join(dir, "*.json")).sort.each do |path|
    slug = File.basename(path, ".json")
    presets[slug] = JSON.parse(File.read(path))
  end
  site.data["presets"] = presets
end
