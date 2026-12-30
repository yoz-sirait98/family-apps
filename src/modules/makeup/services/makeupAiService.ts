import { aiService, type AiGatewayResult } from '@/services/aiService'
import type { AiVisionImagePayload } from '@/modules/pantry/services/pantryService'
import type { MakeupOcrDraft } from '@/modules/makeup/types/makeup'

export interface ScanMakeupProductResponse {
  draft: MakeupOcrDraft
}

export const makeupAiService = {
  async scanProductPhotos(
    familyId: string,
    input: {
      images: AiVisionImagePayload[]
      hintText?: string
    }
  ): Promise<AiGatewayResult<ScanMakeupProductResponse>> {
    return aiService.invoke<ScanMakeupProductResponse>(familyId, 'makeup.scan_product', {
      images: input.images.slice(0, 2),
      hintText: input.hintText?.trim() || undefined
    })
  }
}
