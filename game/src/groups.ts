// Regional colour groups for the thirteen colonies (used by the terrain tint and the HUD legend).
export interface GroupInfo {
  name: string
  color: string
}

export const GROUPS: Record<'newEngland' | 'middle' | 'southern', GroupInfo> = {
  newEngland: { name: 'New England', color: '#8f7bb5' },
  middle: { name: 'Middle Colonies', color: '#6f9a63' },
  southern: { name: 'Southern Colonies', color: '#c98548' },
}
