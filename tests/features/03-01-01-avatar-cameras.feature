@camera
Feature: People show an avatar something with a camera
  As a person talking to an avatar
  I want to turn a camera on only when I choose, see that it is on, and turn it off
  So that the avatar sees only what I show it

  The test fixtures give the Druplicon two cameras, sent when the person
  presses "Look". The browser has a fake camera that does not ask.

  Scenario: A camera turns on only when asked, shows a badge, sends one picture and turns off
    Given I am a logged in user with the "Avatar talker" user
    When I go to "/avatar/druplicon"
    Then I should not see "Camera on:"
     And ".avatar__look" should be hidden
    When I press "Camera"
    Then 1 camera should be on for the avatar "druplicon" within 15 seconds
     And I should see "Camera on:"
     And ".avatar__look" should be visible
    When I press "Look"
    Then the avatar "druplicon" should say "I cannot see pictures yet."
    When I press "Camera off"
    Then I should not see "Camera on:"
     And ".avatar__look" should be hidden
