Feature: The activity log
  As someone whose agents change Threadbear for me
  I want the app to note what I click, open and send, once I've switched it on
  So they can see how I really use it, while nothing I type ever goes in it

  Background:
    Given the app is connected to a runner with the demo threads

  # Both apps write the same lines to the same files, so `tb activity` reads
  # them as one. The press only asks the log what it would note: nothing is
  # pressed.
  @system.activitylog
  Scenario: A click is noted by the tooltip of what was clicked, and where it was
    Given the activity log is on
    When I click the control with the tip "Sort: Needs you first", for the activity log
    Then the activity log has a click on "Sort: Needs you first" in the threads panel

  @system.activitylog
  Scenario: A message sent is noted by what came with it, never its words
    Given the activity log is on
    When I open the thread "Morning brief"
    And I send "nothing of these words goes in the log"
    Then the activity log has a message sent in "Morning brief"
    And the activity log has nothing of "nothing of these words goes in the log"

  # The permission menu's rows have no tooltip to name a click by: a pick is
  # noted by the mode, so a retro can tell whether an email hold was lifted
  # (11 Dec 2026).
  @system.activitylog
  Scenario: A pick from the permission menu is noted by the mode picked
    Given the activity log is on
    When I open the thread "Morning brief"
    And I pick "Ask before edits" from the "permission" menu
    Then the activity log has the menu pick "Permission > Ask before edits"

  # Settings opens over the main window in the GPUI app, so it's noted as a
  # page there, not a window coming to the front. Opening it with the log on
  # once crashed the GPUI app (12 Nov). The Swift app's Settings is a window
  # of its own that scripts can't bring to the front.
  @system.activitylog
  Scenario: Opening Settings is noted as a page
    Given the activity log is on
    When I open Settings, for the activity log
    Then the activity log has the page "settings"

  @system.activitylog
  Scenario: Off, it notes nothing
    Given the activity log is off
    When I click the control with the tip "Sort: Needs you first", for the activity log
    Then the activity log has nothing from today
