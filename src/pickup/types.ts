export type PickupPoint = Readonly<{
  code: string
  city: string
  address: string
  availableForPickup: boolean
}>

export type Registry = Readonly<{
  points: readonly PickupPoint[]
  checkedOn: string
  isSynthetic: boolean
  hasDemoAvailability: boolean
}>
