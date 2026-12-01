<?php

declare(strict_types=1);

namespace Drupal\avatar\Entity;

use Drupal\Core\Config\Entity\ConfigEntityInterface;

/**
 * An avatar: a character with a look, a voice, abilities and a mind.
 */
interface AvatarInterface extends ConfigEntityInterface {

  /**
   * The avatars that come with the module: their keyword and name.
   *
   * A model or picture set to one of these keywords is the module's own
   * models/<keyword>.vrm, images/<keyword>.png and images/<keyword>-face.png.
   */
  const CHARACTERS = [
    'druplicon' => 'Druplicon',
    'drop_friend' => 'Drop friend',
    'drop_family' => 'Drop friend at home',
    'drop_school' => 'Drop friend at school',
    'drop_university' => 'Professor Drop',
    'drop_company' => 'Drop friend at work',
    'drop_organization' => 'Drop friend the volunteer',
    'drop_club' => 'Drop friend the coach',
    'drop_clinic' => 'Drop friend the nurse',
    'drop_test' => 'Drop friend the inspector',
    'drop_girl' => 'Drop girl',
    'drop_pink' => 'Pink Druplicon',
    'drop_boy_hair' => 'Drop boy with hair',
    'drop_family_girl' => 'Drop girl at home',
    'drop_school_girl' => 'Drop girl at school',
    'drop_university_girl' => 'Professor Drop (girl)',
    'drop_company_girl' => 'Drop girl at work',
    'drop_organization_girl' => 'Drop girl the volunteer',
    'drop_club_girl' => 'Drop girl the coach',
    'drop_clinic_girl' => 'Drop girl the nurse',
    'drop_test_girl' => 'Drop girl the inspector',
  ];

  /**
   * The characters of earlier versions and the one that takes each place.
   */
  const RETIRED = [
    'cora' => 'drop_girl',
    'sage' => 'drop_university',
    'explainer' => 'drop_university',
    'coach' => 'drop_club',
    'nurse' => 'drop_clinic',
    'inspector' => 'drop_test',
    'lulu' => 'drop_girl',
    'lulu_school' => 'drop_school',
    'lulu_university' => 'drop_university',
    'lulu_company' => 'drop_company',
    'lulu_organization' => 'drop_organization',
    'lulu_club' => 'drop_club',
    'lulu_clinic' => 'drop_clinic',
    'lulu_test' => 'drop_test',
  ];

  /**
   * What a new avatar may do before a site builder changes anything.
   *
   * The microphone, keep listening and the cameras are off: a person turns
   * them on, and only where the site builder offers them.
   */
  public const DEFAULT_ABILITIES = [
    'speaking' => TRUE,
    'microphone' => FALSE,
    'hands_free' => FALSE,
    'wake_word' => FALSE,
    'wake_names' => '',
    'pause_ms' => 1200,
    'space_to_talk' => TRUE,
    'cameras' => 0,
    'camera_send' => 'on_request',
    'moves' => TRUE,
    'memories' => FALSE,
    'memory_review' => TRUE,
    'memory_days' => 0,
  ];

  /**
   * The browser voice a new avatar speaks with.
   */
  public const DEFAULT_VOICE = [
    'langcode' => 'en',
    'name' => '',
    'rate' => 1.0,
    'pitch' => 1.0,
  ];

  /**
   * Which content holds the people an avatar knows.
   */
  public const DEFAULT_PEOPLE = [
    'bundles' => [],
    'relation_field' => '',
    'birth_date_field' => '',
    'about_field' => '',
  ];

  /**
   * Which content an avatar may look up and read.
   */
  public const DEFAULT_KNOWLEDGE = [
    'bundles' => [],
  ];

  /**
   * The most cameras a person may turn on at once for one avatar.
   */
  public const MAX_CAMERAS = 4;

  /**
   * The sizes of the stage, and their names.
   */
  public const SIZES = [
    'small' => 'Small',
    'medium' => 'Medium',
    'large' => 'Large',
    'xl' => 'Very big',
    'huge' => 'Huge',
  ];

  /**
   * The parts of a character a site may color, by the names of its materials.
   */
  public const PARTS = ['Hair', 'Skin', 'Top', 'Legs', 'Shoes', 'Cap'];

  /**
   * Returns the description for site builders.
   */
  public function getDescription(): string;

  /**
   * Returns who the avatar is, in its own words: minds use it as their brief.
   */
  public function getPersona(): string;

  /**
   * Returns what the avatar says first.
   */
  public function getGreeting(): string;

  /**
   * Returns the model: "druplicon", or the URL or path of a VRM file.
   */
  public function getModel(): string;

  /**
   * Returns the picture: "druplicon", or the URL or path of an image.
   */
  public function getPicture(): string;

  /**
   * Returns the voice settings, defaults included.
   */
  public function getVoice(): array;

  /**
   * The look: the size of the stage and the colors of parts of the character.
   *
   * @return array{size: string, colors: array<string, string>}
   *   The size, one of the keys of SIZES, and colors as #rrggbb by part.
   */
  public function getLook(): array;

  /**
   * Returns every ability, defaults included.
   */
  public function getAbilities(): array;

  /**
   * Returns one ability.
   *
   * @param string $name
   *   A key of self::DEFAULT_ABILITIES.
   */
  public function getAbility(string $name): mixed;

  /**
   * Returns where the people this avatar knows are kept, defaults included.
   */
  public function getPeopleSettings(): array;

  /**
   * Returns which content this avatar may look up and read, defaults included.
   */
  public function getKnowledgeSettings(): array;

  /**
   * Returns the ID of the mind plugin.
   */
  public function getMindId(): string;

  /**
   * Returns the configuration of the mind plugin.
   */
  public function getMindSettings(): array;

  /**
   * Sets the mind plugin and its configuration.
   *
   * In a recipe: setMind: { plugin_id: scripted, settings: { ... } }.
   */
  public function setMind(string $plugin_id, array $settings = []): static;

  /**
   * Changes some abilities; the others stay as they are.
   *
   * In a recipe: setAbilities: { cameras: 2 }.
   */
  public function setAbilities(array $abilities): static;

  /**
   * Changes where the people it knows are kept; the rest stays.
   */
  public function setPeopleSettings(array $people): static;

  /**
   * Changes which content it may look up; the rest stays.
   *
   * In a recipe: setKnowledge: { bundles: [homework, material] }.
   */
  public function setKnowledge(array $knowledge): static;

  /**
   * Changes the voice; the rest stays.
   */
  public function setVoice(array $voice): static;

}
