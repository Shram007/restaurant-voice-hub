import { createContext, useContext, useMemo, useState, ReactNode } from "react";
import { restaurants } from "@/demo/seed";

type RestaurantContextValue = {
  selectedRestaurantId: string;
  setSelectedRestaurantId: (restaurantId: string) => void;
};

const KEY = "selected_restaurant_id";

const firstRestaurant = () => {
  try {
    const saved = localStorage.getItem(KEY);
    if (restaurants.some((r) => r.id === saved)) return saved!;
  } catch {
    // Storage is blocked, so start from the first one.
  }
  return restaurants[0].id;
};

const RestaurantContext = createContext<RestaurantContextValue | undefined>(undefined);

export function RestaurantProvider({ children }: { children: ReactNode }) {
  const [selectedRestaurantIdState, setSelectedRestaurantIdState] = useState<string>(firstRestaurant);

  const setSelectedRestaurantId = (restaurantId: string) => {
    setSelectedRestaurantIdState(restaurantId);
    try {
      localStorage.setItem(KEY, restaurantId);
    } catch {
      // Storage is blocked. The choice lasts until the page is reloaded.
    }
  };

  const value = useMemo(
    () => ({
      selectedRestaurantId: selectedRestaurantIdState,
      setSelectedRestaurantId,
    }),
    [selectedRestaurantIdState]
  );

  return <RestaurantContext.Provider value={value}>{children}</RestaurantContext.Provider>;
}

export function useRestaurant() {
  const context = useContext(RestaurantContext);
  if (!context) {
    throw new Error("useRestaurant must be used within RestaurantProvider");
  }
  return context;
}
