# Requirements Document: dig-panel-width

## Introduction

After a round, the Daily Dig shaft column widened from 340px to 520px (420px below 1180px). On screens 1180px to 1400px wide that made the shaft wider than the drawing panel. The shaft now keeps one width in every phase.

## Requirements

### Requirement 1: One shaft width

**User Story:** As a player, I want the shaft to stay the same size after I draw, so that the screen does not jump.

#### Acceptance Criteria

1. WHEN a round ends and the dig starts, THE shaft column SHALL keep the width it had while drawing: 300px from 700px wide, 340px from 1180px wide.
2. AT 1180px, 1440px and 1920px wide, THE shaft column SHALL NOT be wider than the drawing column.
3. BELOW 700px wide, THE phone layout SHALL NOT change.
4. THE prototype `docs/design/prototypes/dir-2.html` SHALL NOT change.
