# frozen_string_literal: true

# Digits-only tel: links. Keep in sync with scripts/lib/phone.js.
module Jekyll
  module PhoneFilter
    def tel_href(input)
      digits = input.to_s.gsub(/\D/, "")
      digits.empty? ? "" : "tel:#{digits}"
    end
  end
end

Liquid::Template.register_filter(Jekyll::PhoneFilter)
