Feature: An avatar of one's own
  As a person with the "Have an avatar of their own" permission
  I want my own copy of an avatar, kept on my account
  So that my avatar looks the way I chose on every page and device

  The site sends a person's own copy in a part of its own, a moment after
  the page, so the rest of the avatar is the same for everyone.

  Scenario: My own copy comes back after the page loads
    Given I am a logged in user with the "Avatar talker" user
    When I go to "/avatar/druplicon"
    Then the avatar "druplicon" should be drawn within 40 seconds
    When I press "Avatar and voice"
     And I press "Make it mine"
     And I press "Large"
    Then the avatar "druplicon" should be shown "large"
    When I forget what this browser keeps
     And I go to "/avatar/druplicon"
    Then the avatar "druplicon" should be drawn within 40 seconds
     And the avatar "druplicon" should be shown "large"
    When I press "Avatar and voice"
     And I press "Back to the site's look"
    Then the avatar "druplicon" should be shown "medium"
