// Game Book Hub: адресът на хъба, дали играта е отворена през него.

export const HUB_URL = 'https://gamebookhub.com'
/** къде води бутонът ← (блокът в хъба) */
export const HUB_BACK = `${HUB_URL}/#games`

/** отворена като път на хъба (gamebookhub.com/ynderground/) */
export const inHub = typeof location !== 'undefined' && /(^|\.)gamebookhub\.com$/.test(location.hostname)
