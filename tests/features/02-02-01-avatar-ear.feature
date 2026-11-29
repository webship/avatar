Feature: The avatar hears its name, a pause and the Space bar
  As a person talking to an avatar
  I want it to answer only when I say its name, wait for me to finish, and hear me while I hold Space
  So that I can talk to it in a room with people, and without the mouse

  The test fixtures give the Druplicon the microphone, keep listening, listen
  for its name (and "Drupal drop"), a pause of 0.8 seconds and hold Space to
  talk. A test microphone stands in for the browser's speech recognition.

  Background:
    Given I am a logged in user with the "Avatar talker" user
      And the browser hears with a test microphone
     When I go to "/avatar/druplicon"
     Then the avatar "druplicon" should be drawn within 40 seconds

  Scenario: Listening for its name, it answers only when called
    When I press "Listen for “Druplicon”"
    Then the avatar "druplicon" should be listening for its name
    When the test microphone hears "what is Drupal"
    Then the avatar "druplicon" should not say "made by a worldwide community" within 3 seconds
    When the test microphone hears "Druplicon, what is Drupal?"
    Then the avatar "druplicon" should say "made by a worldwide community"

  Scenario: Its name alone makes it listen to the next phrase
    When I press "Listen for “Druplicon”"
     And the test microphone hears "Hey Drupal drop"
    Then I should see "Yes? I am listening."
    When the test microphone hears "what is Drupal"
    Then the avatar "druplicon" should say "made by a worldwide community"

  Scenario: Holding the Space bar is holding the talk button
    When I hold the Space bar
     And the test microphone hears "What is Drupal?"
     And I let go of the Space bar
    Then the avatar "druplicon" should say "made by a worldwide community"

  Scenario: A blocked microphone says how to allow it
    Given the browser blocks the test microphone
     When I go to "/avatar/druplicon"
      And I press "Listen for “Druplicon”"
     Then I should see "The microphone is blocked. Allow it for this site in the address bar of the browser"
