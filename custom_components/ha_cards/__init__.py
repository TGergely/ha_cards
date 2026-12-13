"""HA Cards: a pack of Lovelace cards. No entities, only cards."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import DOMAIN, ENTRY_URL, FRONTEND_URL


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the frontend folder and load its entry module on every dashboard (once per run)."""
    store = hass.data.setdefault(DOMAIN, {})
    if not store.get("registered"):
        folder = Path(__file__).parent / "frontend"
        # cache_headers=False: the browser revalidates (ETag), so an update needs no restart
        await hass.http.async_register_static_paths(
            [StaticPathConfig(FRONTEND_URL, str(folder), cache_headers=False)]
        )
        add_extra_js_url(hass, ENTRY_URL)
        store["registered"] = True
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Nothing to unload; the cards stay loaded until the next restart."""
    return True
