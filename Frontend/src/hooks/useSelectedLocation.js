import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
// NOTE (Phase 2 data integrity): this store never fabricates location data.
// There is no "Downtown District" fixture, a previous mock with invented
// severity/reports/population/trends was deleted. selectLocation stores
// exactly what the caller passes; nothing is merged over fake defaults.
// Create Zustand store for selected location state, shown in ContextPanel.
const useSelectedLocation = create(
  devtools(
    (set) => ({
      // State
      selectedLocation: null,
      isPanelOpen: false, // Default closed
      // Actions
      selectLocation: (location) => {
        set({
          selectedLocation:
            location && typeof location === 'object' ? { ...location } : null,
          isPanelOpen: false,
        });
      },
      clearLocation: () => {
        set({
          selectedLocation: null,
          isPanelOpen: false,
        });
      },
      togglePanel: () => {
        set((state) => ({ isPanelOpen: !state.isPanelOpen }));
      },
      openPanel: () => {
        set({ isPanelOpen: true });
      },
      closePanel: () => {
        set({ isPanelOpen: false });
      },
    }),
    {
      name: 'selected-location-store',
    }
  )
);

export default useSelectedLocation;
