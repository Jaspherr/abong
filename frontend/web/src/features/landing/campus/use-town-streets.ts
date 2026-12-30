import { useQuery } from "@tanstack/react-query"
import { qk } from "@/lib/query"
import { streetsService } from "@/services"

/** One town's streets, loaded once and only when `wanted`. */
export function useTownStreets(townId: string, wanted: boolean) {
  return useQuery({
    queryKey: qk.streets(townId),
    queryFn: () => streetsService.load(townId),
    enabled: wanted && streetsService.hasTown(townId),
    staleTime: Infinity,
    retry: 1,
  })
}
