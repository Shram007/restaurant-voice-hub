import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useData } from "@/data-context";
import { useRestaurant } from "@/restaurant-context";
import type { Api } from "@/services/types";

/** Loads something for the chosen restaurant. On the live server it checks again every 15 seconds. */
export function useRestaurantData<T>(
  name: string,
  load: (api: Api, restaurantId: string) => Promise<T>,
  options: { extra?: unknown[]; poll?: boolean } = {},
) {
  const { api, source } = useData();
  const { selectedRestaurantId } = useRestaurant();
  return useQuery({
    queryKey: [source, selectedRestaurantId, name, ...(options.extra ?? [])],
    queryFn: () => load(api, selectedRestaurantId),
    refetchInterval: source === "live" && options.poll ? 15_000 : false,
    placeholderData: options.extra ? keepPreviousData : undefined,
  });
}
