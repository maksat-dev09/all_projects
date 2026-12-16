import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateBookingInput } from "@ajybek/shared";
import type { BookingDto, RestaurantDetail, RestaurantSummary, ReviewDto, Slot } from "@ajybek/shared/constants";
import { api } from "./client";
import { useAuth } from "../auth/AuthContext";

export interface RestaurantFilters {
  q?: string;
  category?: string;
  features?: string[];
  sort?: string;
}

function qs(f: RestaurantFilters) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.category) p.set("category", f.category);
  f.features?.forEach((x) => p.append("features", x));
  if (f.sort) p.set("sort", f.sort);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const useRestaurants = (f: RestaurantFilters) =>
  useQuery({
    queryKey: ["restaurants", f],
    queryFn: ({ signal }) => api<{ items: RestaurantSummary[] }>(`/restaurants${qs(f)}`, { signal }),
    placeholderData: keepPreviousData,
  });

export const useRestaurant = (slug: string) =>
  useQuery({ queryKey: ["restaurant", slug], queryFn: () => api<RestaurantDetail>(`/restaurants/${encodeURIComponent(slug)}`) });

export const useReviews = (id: string | undefined) =>
  useQuery({
    queryKey: ["reviews", id],
    enabled: !!id,
    queryFn: () => api<{ items: ReviewDto[]; nextCursor: string | null }>(`/restaurants/${id}/reviews`),
  });

export const useAvailability = (id: string | undefined, date: string, partySize: number, zone?: string) =>
  useQuery({
    queryKey: ["availability", id, date, partySize, zone],
    enabled: !!id,
    queryFn: () =>
      api<{ slots: Slot[] }>(`/restaurants/${id}/availability?date=${date}&partySize=${partySize}${zone ? `&zone=${zone}` : ""}`),
    refetchInterval: 30_000, // бош убакыттар жаңыланып турат
  });

export const useMyBookings = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-bookings", user?.id],
    enabled: !!user,
    queryFn: () => api<{ items: BookingDto[] }>("/bookings/mine"),
  });
};

export const useCreateBooking = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateBookingInput) => api<BookingDto>("/bookings", { method: "POST", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-bookings"] });
      void qc.invalidateQueries({ queryKey: ["availability"] });
    },
  });
};

export const useFavorites = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["favorites", user?.id],
    enabled: !!user,
    queryFn: () => api<{ items: RestaurantSummary[] }>("/me/favorites"),
  });
};

export const useToggleFavorite = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => api(`/me/favorites/${id}`, { method: on ? "PUT" : "DELETE" }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["favorites"] }),
  });
};
