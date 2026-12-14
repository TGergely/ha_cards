/*
 * HA Cards pack - entry point.
 *
 * The integration loads only this file on every dashboard. To add a card:
 *   1. create frontend/cards/<name>.js (it registers itself with customElements.define
 *      and window.customCards),
 *   2. add one import line below.
 */
import "./cards/water-meter-duo-card.js";
import "./cards/ups-card.js";
