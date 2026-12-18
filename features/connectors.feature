Feature: Settings › Connectors
  As someone using connectors across agents
  I want to see which services are signed in, and sign one back in from there
  So an agent never stalls on a service I didn't know had signed out

  Background:
    Given the app is connected to a runner with the demo threads

  @connectors.panel
  Scenario: Each service says whether it's signed in, and a signed-out one has Connect
    When I open Settings on "connectors"
    Then Settings › Connectors' heading is "Connectors"
    And Settings › Connectors lists "Notion: Signed in"
    And Settings › Connectors lists "Sentry: Signed out [Connect]"
    And Settings › Connectors lists "  The sign-in expired."

  # What Set up makes runs on this Mac: "This Mac", not "127" (Wayne, 8 Nov).
  @connectors.panel
  Scenario: A gateway on this Mac is called This Mac
    When I open Settings on "connectors"
    And the gateway on this Mac times out
    Then Settings › Connectors lists "Can't reach This Mac: timed out."

  @connectors.panel
  Scenario: It says when the gateway can't be reached, and catches up once it's back
    When I open Settings on "connectors"
    And the gateway can't be reached
    Then Settings › Connectors lists "Can't reach mac-mini: timed out."
    When every service on the gateway is signed in
    Then Settings › Connectors lists "Sentry: Signed in"
    And Settings › Connectors doesn't list "Can't reach mac-mini: timed out."

  @connectors.panel
  Scenario: A new agent key is copied through its form and can be revoked
    When I open Settings on "connectors"
    And I press "Let Grok Bot, Notion" in Settings › Connectors
    And I press "Make a key for Grok Bot" in Settings › Connectors
    Then Settings › Connectors lists "Header value: Bearer tba_•••••••• [Copy]"
    And Settings › Connectors never displays the new secret
    When I press "End this key" in Settings › Connectors
    Then Settings › Connectors doesn't list "Grok Bot: Read only, reads threads it started"
    And Settings › Connectors doesn't list "Header value: Bearer tba_•••••••• [Copy]"

  @connectors.panel
  Scenario: Closing Settings puts the one-time key away
    When I open Settings on "connectors"
    And I press "Let Grok Bot, Notion" in Settings › Connectors
    And I press "Make a key for Grok Bot" in Settings › Connectors
    Then Settings › Connectors lists "Header value: Bearer tba_•••••••• [Copy]"
    When I close and reopen Settings › Connectors
    Then Settings › Connectors doesn't list "Header value: Bearer tba_•••••••• [Copy]"
    And Settings › Connectors lists "Grok Bot: Read only, reads threads it started"

  @connectors.panel
  Scenario: Slack explains why it cannot take a key
    When I open Settings on "connectors"
    And I press "Let Grok Bot, Notion" in Settings › Connectors
    And I press "Connect Slack to Threadbear" in Settings › Connectors
    Then Settings › Connectors doesn't list "Make key"
    And Settings › Connectors lists "Slackbot only connects to servers that sign in with OAuth or with Slack's own sign-in, through a Slack app. It can't take a key, so Threadbear can't connect to it yet."

  # The Swift driver cannot inspect the new agent rows in its panel dump.
  @connectors.panel
  Scenario: A failed outside-agent refresh keeps the last list without an error banner
    When I open Settings on "connectors"
    And I press "Let Grok Bot, Notion" in Settings › Connectors
    And I press "Make a key for Grok Bot" in Settings › Connectors
    Then Settings › Connectors lists "Grok Bot: Read only, reads threads it started"
    When I press "Put the key away" in Settings › Connectors
    And the outside-agent list temporarily fails
    And I close and reopen Settings › Connectors
    And I press "Check all connections again" in Settings › Connectors
    Then the app's log says "agents.list failed: Outside agents temporarily unavailable"
    And the outside-agent refresh leaves no error banner
    And Settings › Connectors lists "Grok Bot: Read only, reads threads it started"

  @connectors.panel
  Scenario: My accounts appear together before the services I can add
    When I open Settings on "connectors"
    Then Settings › Connectors lists "Services you can add on this device [Show]"
    And Settings › Connectors lists "Gmail · Personal: Signed in [Manage] [Remove]"
    And Settings › Connectors lists "Gmail · Personal · Same account in Codex [Apply]"
    And Settings › Connectors lists "List labels"
    And Settings › Connectors lists "Notion: Signed in"
    And Settings › Connectors doesn't list "DeepWiki [Add]"
    When I press "Show or hide services" in Settings
    Then Settings › Connectors lists "DeepWiki [Add]"

  @connectors.panel
  Scenario: With no accounts yet I can add a service straight away
    Given I have no connectors yet
    When I open Settings on "connectors"
    Then Settings › Connectors lists "Gmail [Add]"
    And Settings › Connectors lists "DeepWiki [Add]"
    And Settings › Connectors doesn't list "Services you can add on this device [Show]"
    And Settings › Connectors doesn't list "No Connectors gateway is set up for this runner."
    When I press "Add Gmail" in Settings
    Then Settings › Connectors lists "Gmail: Signed out [Connect] [Remove]"
    And Settings › Connectors lists "DeepWiki [Add]"

  @connectors.panel
  Scenario: Slack needs an app of my own, and an agent sets it up with me
    Given I have no connectors yet
    And Slack needs an app of my own
    When I open Settings on "connectors"
    Then Settings › Connectors lists "Slack: Needs your own Slack app [Set up with an agent]"
    And Settings › Connectors doesn't list "Slack [Add]"
    When I press "Start a thread that helps you make your own Slack app" in Settings
    Then the thread "Set up Slack" is open

  @connectors.panel
  Scenario: I can reconnect on a shared host and see each account once
    Given the same host reports my connectors both ways
    When I open Settings on "connectors"
    Then Settings › Connectors lists "Gmail (Work): Signed out [Connect]"
    And Settings › Connectors lists "Gmail (Personal): Signed in [Manage]"
    And Settings › Connectors lists "Team docs: Signed in [Manage]"
    And Settings › Connectors doesn't list "Gmail (Personal): Signed in"
    And Settings › Connectors doesn't list "Gmail (Work): Signed out"
    And Settings › Connectors doesn't list "DeepWiki [Add]"
    When I press "Open Gmail (Work)" in Settings
    Then Settings › Connectors lists "Gmail (Work): Signed in [Manage]"
