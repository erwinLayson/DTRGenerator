import type {
  MatchConfidence,
  TimeSheetEmployeeGroup,
  WorkEmployeeMetadata,
} from '../../types/index.ts'

interface ParsedNameTokens {
  surname: string
  tokens: string[]
}

function normalizeNameTokens(fullName: string): ParsedNameTokens {
  const trimmed = fullName.trim().toLowerCase()
  if (!trimmed) {
    return { surname: '', tokens: [] }
  }

  const allTokens = trimmed
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0)

  if (trimmed.includes(',')) {
    const beforeComma = trimmed
      .split(',')[0]
      .replace(/[^a-z\s]/g, ' ')
      .trim()
    const surnameTokens = beforeComma.split(/\s+/).filter(Boolean)
    return {
      surname: surnameTokens[surnameTokens.length - 1] ?? allTokens[0] ?? '',
      tokens: allTokens,
    }
  }

  // Format like "Erwin B. Layson" -> last token is surname
  return {
    surname: allTokens[allTokens.length - 1] ?? '',
    tokens: allTokens,
  }
}

export interface EmployeeMatchResult {
  matchedMetadata: WorkEmployeeMetadata | null
  confidence: MatchConfidence
}

/**
 * Matches a TimeSheet column group header (e.g. "Balolong", "Layson") against
 * employee metadata records extracted from the Work worksheet.
 * Supports both "Last, First M." and "First M. Last" formats without hardcoding names.
 */
export function matchGroupToWorkEmployee(
  groupLabel: string,
  workMetadata: WorkEmployeeMetadata[],
): EmployeeMatchResult {
  const normalizedGroup = groupLabel
    .trim()
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .trim()

  if (!normalizedGroup || workMetadata.length === 0) {
    return { matchedMetadata: null, confidence: 'unmatched' }
  }

  const parsedEntries = workMetadata.map((entry) => ({
    entry,
    parsed: normalizeNameTokens(entry.fullName),
  }))

  // 1. Exact surname match
  const surnameMatches = parsedEntries.filter(
    (item) => item.parsed.surname === normalizedGroup,
  )
  if (surnameMatches.length === 1) {
    return { matchedMetadata: surnameMatches[0].entry, confidence: 'exact' }
  }
  if (surnameMatches.length > 1) {
    return { matchedMetadata: surnameMatches[0].entry, confidence: 'partial' }
  }

  // 2. Exact token match anywhere in name
  const tokenMatches = parsedEntries.filter((item) =>
    item.parsed.tokens.includes(normalizedGroup),
  )
  if (tokenMatches.length === 1) {
    return { matchedMetadata: tokenMatches[0].entry, confidence: 'exact' }
  }
  if (tokenMatches.length > 1) {
    return { matchedMetadata: tokenMatches[0].entry, confidence: 'partial' }
  }

  // 3. Partial prefix/substring match (handles minor spelling variations)
  const partialMatches = parsedEntries.filter((item) =>
    item.parsed.tokens.some(
      (token) => token.startsWith(normalizedGroup) || normalizedGroup.startsWith(token),
    ),
  )
  if (partialMatches.length >= 1) {
    return { matchedMetadata: partialMatches[0].entry, confidence: 'partial' }
  }

  return { matchedMetadata: null, confidence: 'unmatched' }
}

/**
 * Applies automatic mapping across all detected TimeSheet groups against Work metadata.
 */
export function mapTimeSheetGroupsToWorkMetadata(
  groups: TimeSheetEmployeeGroup[],
  workMetadata: WorkEmployeeMetadata[],
): TimeSheetEmployeeGroup[] {
  return groups.map((group) => {
    const match = matchGroupToWorkEmployee(group.groupLabel, workMetadata)
    return {
      ...group,
      matchedWorkMetadataId: match.matchedMetadata?.id,
      matchConfidence: match.confidence,
    }
  })
}
