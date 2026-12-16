Feature: One Tasks board with my columns
  With One Tasks on, the Tasks page groups project tasks by the board's own
  columns (Backlog, On Deck, Shaping, Building, Observing, Done, Paused,
  Canceled) instead of the status groups, and the columns rename, move and
  delete from their menu. Dragging cards needs the real pointer, so it's
  tried on Tinker Desk (features/README.md, "Real screen").

  Background:
    Given the app is connected to a runner with the demo threads

  @projects.tasks @task-workspace @tasks-merged
  Scenario: The board opens on my columns, in their order
    When I click "Workspace" in the activity bar
    And I press the control "Show task columns"
    Then the board's first columns are "Backlog, On Deck"

  @projects.tasks @task-workspace @tasks-merged
  Scenario: A column moves, renames and deletes from its menu
    When I click "Workspace" in the activity bar
    And I press the control "Show task columns"
    Then the board's first columns are "Backlog, On Deck"
    When I press the control "Edit the On Deck column"
    And I pick "Move left" from the open menu
    Then the board's first columns are "On Deck, Backlog"
    When I press the control "Edit the On Deck column"
    And I pick "Rename" from the open menu
    And I type "Next up" where the cursor is
    And I press Return
    Then the board's first columns are "Next up, Backlog"
    When I press the control "Edit the Next up column"
    And I pick "Delete column" from the open menu
    Then the board's first columns are "Backlog, Shaping"

  @projects.tasks @task-workspace
  Scenario: With One Tasks off the status groups stay
    When I click "Workspace" in the activity bar
    And I press the control "Show task columns"
    Then the thread has 0 task controls named "Edit the Backlog column"
