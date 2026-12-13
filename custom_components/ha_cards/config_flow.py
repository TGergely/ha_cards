"""One-click setup: the integration has no options, adding it only turns the cards on."""

from __future__ import annotations

from homeassistant import config_entries

from .const import DOMAIN


class HaCardsConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is None:
            return self.async_show_form(step_id="user")
        return self.async_create_entry(title="HA Cards", data={})
