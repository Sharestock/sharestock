export type VolumeClaim = {
  signature: string
  time: number | null
  gift: string
  claimer: string
  mint: string
  amount: string
  decimals: number
  ticker: string
  name: string
}

export type VolumeWaiting = {
  gift: string
  mint: string
  amount: string
  decimals: number
  ticker: string
  name: string
}

export type VolumeIndex = {
  claims: VolumeClaim[]
  waiting: VolumeWaiting[]
}
