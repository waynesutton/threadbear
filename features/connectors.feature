Feature: Settings › Connectors
  As someone whose agents use services through my Connectors gateway
  I want to see which services are signed in, and sign one back in from there
  So an agent never stalls on a service I didn't know had signed out

  Background:
    Given the app is connected to a runner with the demo threads

  @connectors.panel
  Scenario: Each service says whether it's signed in, and a signed-out one has Connect
    When I open Settings on "connectors"
    Then Settings › Connectors' heading is "mac-mini"
    And Settings › Connectors lists "Notion: Signed in"
    And Settings › Connectors lists "Sentry: Signed out [Connect]"
    And Settings › Connectors lists "  The sign-in expired."

  # What Set up makes runs on this Mac: "This Mac", not "127" (Wayne, 8 Nov).
  @connectors.panel
  Scenario: A gateway on this Mac is called This Mac
    When I open Settings on "connectors"
    And the gateway moves to this Mac
    Then Settings › Connectors' heading is "This Mac"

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
    And I press "Check the gateway again now" in Settings › Connectors
    Then the app's log says "agents.list failed: Outside agents temporarily unavailable"
    And the outside-agent refresh leaves no error banner
    And Settings › Connectors lists "Grok Bot: Read only, reads threads it started"

  @connectors.panel
  Scenario: Shared tools sit alongside the existing gateway
    When I open Settings on "connectors"
    Then Settings › Connectors lists "Shared connections"
    And Settings › Connectors lists "Gmail · Personal"
    And Settings › Connectors lists "Gmail · Personal · Same account in Codex [Apply]"
    And Settings › Connectors lists "List labels"
    And Settings › Connectors lists "Notion: Signed in"
