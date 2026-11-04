# CineSphere Responsive Styling Refactoring Plan

> **Superseded (2026-11-04).** The fluid 1080p/4K layout work described here
> shipped through the
> [fluid TV layout plan](docs/superpowers/plans/2026-10-23-fluid-tv-layout.md)
> and the split stylesheets in `src/styles/`. This file is kept as historical
> context and is not an open plan.

## Current Problems
1. Heavy use of fixed positioning and exact pixel values throughout 
2. Hardcoded dimensions that don't adapt to different screen sizes or resolutions
3. Limited responsiveness for varying TV screen dimensions
4. Inflexible layout that doesn't support different viewing experiences

## Approach
Refactor to use modern CSS approaches:
- CSS Grid and Flexbox for responsive layouts
- Relative units (rem, em, vw, vh) instead of fixed pixels
- CSS custom properties for consistent theming
- Media queries for adaptive behavior
- Viewport-aware sizing

## Key Areas to Refactor

### 1. Layout Structure
- Replace fixed positioning with fluid layouts
- Use CSS Grid for main page sections
- Implement flexible flexbox for navigation and content flow

### 2. Typography
- Use relative units for font sizes (rem/em)
- Implement responsive typography

### 3. Components
- Cards, shelves, and media grids should be responsive
- Hero section should adapt to different screen heights
- Player controls should scale with viewport

### 4. Navigation and Focus
- Maintain remote control accessibility
- Keep focus indication scalable

## Implementation Steps

### Phase 1: Core Structure Refactoring
1. Create CSS custom properties for consistent theming
2. Replace fixed heights/widths with relative units
3. Implement responsive grid layouts

### Phase 2: Component-Specific Refactoring  
1. Responsive hero section
2. Flexible card grids
3. Adaptable player components

### Phase 3: Testing and Validation
1. Verify remote control behavior
2. Test different screen sizes
3. Validate accessibility

## Expected Benefits
- Better adaptability to different TV screen sizes
- Improved maintainability through consistent theming
- More accessible layouts for different viewing preferences
- Reduced need for device-specific adjustments