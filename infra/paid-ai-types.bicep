@export()
@sealed()
@description('Optional informational Speech pricing; legacy caps are accepted but ignored.')
type SpeechSettings = {
  usdPerMillionCharacters: string?
  rateSource: string?
  rateCheckedOn: string?
  perRunCapUsd: string?
  totalBudgetUsd: string?
}

@export()
@sealed()
@description('Approved Foundry deployment with optional price estimates; legacy caps are ignored.')
type LyricSettings = {
  @minLength(1)
  modelName: string
  @minLength(1)
  modelVersion: string
  modelSku: 'Standard' | 'GlobalStandard' | 'DataZoneStandard'
  @minValue(1)
  modelCapacity: int
  modelCallMaxUsd: string?
  safetyCallMaxUsd: string?
  perActionCapUsd: string?
  totalBudgetUsd: string?
}
