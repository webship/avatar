<?php

declare(strict_types=1);

namespace Drupal\avatar\Entity;

use Drupal\avatar\AvatarAccessControlHandler;
use Drupal\avatar\AvatarListBuilder;
use Drupal\avatar\Form\AvatarForm;
use Drupal\Core\Config\Action\Attribute\ActionMethod;
use Drupal\Core\Config\Entity\ConfigEntityBase;
use Drupal\Core\Entity\Attribute\ConfigEntityType;
use Drupal\Core\Entity\EntityDeleteForm;
use Drupal\Core\Entity\Routing\AdminHtmlRouteProvider;
use Drupal\Core\StringTranslation\TranslatableMarkup;

/**
 * Defines the avatar configuration entity.
 */
#[ConfigEntityType(
  id: 'avatar',
  label: new TranslatableMarkup('Avatar'),
  label_collection: new TranslatableMarkup('Avatars'),
  label_singular: new TranslatableMarkup('avatar'),
  label_plural: new TranslatableMarkup('avatars'),
  config_prefix: 'avatar',
  entity_keys: [
    'id' => 'id',
    'label' => 'label',
    'uuid' => 'uuid',
    'status' => 'status',
  ],
  handlers: [
    'access' => AvatarAccessControlHandler::class,
    'list_builder' => AvatarListBuilder::class,
    'form' => [
      'add' => AvatarForm::class,
      'edit' => AvatarForm::class,
      'delete' => EntityDeleteForm::class,
    ],
    'route_provider' => [
      'html' => AdminHtmlRouteProvider::class,
    ],
  ],
  links: [
    'collection' => '/admin/structure/avatar',
    'add-form' => '/admin/structure/avatar/add',
    'edit-form' => '/admin/structure/avatar/{avatar}',
    'delete-form' => '/admin/structure/avatar/{avatar}/delete',
    'enable' => '/admin/structure/avatar/{avatar}/enable',
    'disable' => '/admin/structure/avatar/{avatar}/disable',
  ],
  admin_permission: 'administer avatars',
  label_count: [
    'singular' => '@count avatar',
    'plural' => '@count avatars',
  ],
  config_export: [
    'id',
    'label',
    'description',
    'persona',
    'greeting',
    'model',
    'picture',
    'voice',
    'look',
    'abilities',
    'people',
    'knowledge',
    'mind',
    'mind_settings',
  ],
)]
class Avatar extends ConfigEntityBase implements AvatarInterface {

  /**
   * The machine name.
   */
  protected ?string $id = NULL;

  /**
   * The name people see.
   */
  protected string $label = '';

  /**
   * The description for site builders.
   */
  protected string $description = '';

  /**
   * Who the avatar is, for its mind.
   */
  protected string $persona = '';

  /**
   * What it says first.
   */
  protected string $greeting = '';

  /**
   * The model: "druplicon", or the URL or path of a VRM file.
   */
  protected string $model = 'druplicon';

  /**
   * The picture: "druplicon", or the URL or path of an image.
   */
  protected string $picture = 'druplicon';

  /**
   * The voice settings.
   */
  protected array $voice = [];

  /**
   * The look: the size of the stage and the colors of parts.
   */
  protected array $look = [];

  /**
   * The abilities.
   */
  protected array $abilities = [];

  /**
   * Where the people it knows are kept.
   */
  protected array $people = [];

  /**
   * Which content it may look up and read.
   */
  protected array $knowledge = [];

  /**
   * The mind plugin ID.
   */
  protected string $mind = 'scripted';

  /**
   * The mind plugin configuration.
   */
  // phpcs:ignore Drupal.NamingConventions.ValidVariableName.LowerCamelName, Drupal.Commenting.VariableComment.Missing
  protected array $mind_settings = [];

  /**
   * {@inheritdoc}
   */
  public function getDescription(): string {
    return $this->description;
  }

  /**
   * {@inheritdoc}
   */
  public function getPersona(): string {
    return $this->persona;
  }

  /**
   * {@inheritdoc}
   */
  public function getGreeting(): string {
    return $this->greeting;
  }

  /**
   * {@inheritdoc}
   */
  public function getModel(): string {
    return self::RETIRED[$this->model] ?? ($this->model !== '' ? $this->model : 'druplicon');
  }

  /**
   * {@inheritdoc}
   */
  public function getPicture(): string {
    return self::RETIRED[$this->picture] ?? ($this->picture !== '' ? $this->picture : 'druplicon');
  }

  /**
   * {@inheritdoc}
   */
  public function getVoice(): array {
    $voice = $this->voice + self::DEFAULT_VOICE;
    $voice['rate'] = (float) $voice['rate'];
    $voice['pitch'] = (float) $voice['pitch'];
    return $voice;
  }

  /**
   * {@inheritdoc}
   */
  public function getAbilities(): array {
    $abilities = $this->abilities + self::DEFAULT_ABILITIES;
    $abilities['cameras'] = max(0, min(self::MAX_CAMERAS, (int) $abilities['cameras']));
    $abilities['memory_days'] = max(0, (int) $abilities['memory_days']);
    if (!in_array($abilities['camera_send'], ['on_request', 'each_message'], TRUE)) {
      $abilities['camera_send'] = 'on_request';
    }
    $abilities['pause_ms'] = max(400, min(5000, (int) $abilities['pause_ms']));
    $abilities['wake_names'] = trim((string) $abilities['wake_names']);
    $abilities['browser_sites'] = trim((string) $abilities['browser_sites']);
    // Keep listening and listening for its name are part of the microphone.
    if (empty($abilities['microphone'])) {
      $abilities['hands_free'] = FALSE;
      $abilities['wake_word'] = FALSE;
      $abilities['space_to_talk'] = FALSE;
    }
    return $abilities;
  }

  /**
   * {@inheritdoc}
   */
  public function getAbility(string $name): mixed {
    return $this->getAbilities()[$name] ?? NULL;
  }

  /**
   * {@inheritdoc}
   */
  public function getPeopleSettings(): array {
    $people = $this->people + self::DEFAULT_PEOPLE;
    $people['bundles'] = array_values(array_filter((array) $people['bundles']));
    return $people;
  }

  /**
   * {@inheritdoc}
   */
  public function getMindId(): string {
    return $this->mind !== '' ? $this->mind : 'scripted';
  }

  /**
   * {@inheritdoc}
   */
  public function getMindSettings(): array {
    return $this->mind_settings;
  }

  /**
   * {@inheritdoc}
   */
  #[ActionMethod(adminLabel: new TranslatableMarkup('Set the mind'), pluralize: FALSE)]
  public function setMind(string $plugin_id, array $settings = []): static {
    $this->mind = $plugin_id;
    $this->mind_settings = $settings;
    return $this;
  }

  /**
   * {@inheritdoc}
   */
  public function getKnowledgeSettings(): array {
    $knowledge = $this->knowledge + self::DEFAULT_KNOWLEDGE;
    $knowledge['bundles'] = array_values(array_filter((array) $knowledge['bundles']));
    return $knowledge;
  }

  /**
   * {@inheritdoc}
   */
  #[ActionMethod(adminLabel: new TranslatableMarkup('Set what it may look up'), pluralize: FALSE)]
  public function setKnowledge(array $knowledge): static {
    $this->knowledge = array_intersect_key($knowledge, self::DEFAULT_KNOWLEDGE) + $this->knowledge;
    return $this;
  }

  /**
   * {@inheritdoc}
   */
  #[ActionMethod(adminLabel: new TranslatableMarkup('Set abilities'), pluralize: FALSE)]
  public function setAbilities(array $abilities): static {
    $this->abilities = array_intersect_key($abilities, self::DEFAULT_ABILITIES) + $this->abilities;
    return $this;
  }

  /**
   * {@inheritdoc}
   */
  #[ActionMethod(adminLabel: new TranslatableMarkup('Set the people it knows'), pluralize: FALSE)]
  public function setPeopleSettings(array $people): static {
    $this->people = array_intersect_key($people, self::DEFAULT_PEOPLE) + $this->people;
    return $this;
  }

  /**
   * {@inheritdoc}
   */
  #[ActionMethod(adminLabel: new TranslatableMarkup('Set the look'), pluralize: FALSE)]
  public function setLook(array $look): static {
    // Colors add to the parts already colored; a size replaces the size.
    $colors = array_merge((array) ($this->look['colors'] ?? []), (array) ($look['colors'] ?? []));
    $this->look = ['colors' => $colors] + $look + $this->look;
    $this->look = $this->getLook();
    return $this;
  }

  /**
   * {@inheritdoc}
   */
  public function getLook(): array {
    $size = (string) ($this->look['size'] ?? 'medium');
    $colors = [];
    foreach ((array) ($this->look['colors'] ?? []) as $part => $color) {
      $part = trim((string) $part);
      if ($part !== '' && preg_match('/^#[0-9a-f]{6}$/i', (string) $color)) {
        $colors[mb_substr($part, 0, 24)] = strtolower((string) $color);
      }
    }
    // Other characters a person may pick for this avatar: the module's own,
    // or "<module>:<name>" of another module, eight at most.
    $characters = [];
    foreach ((array) ($this->look['characters'] ?? []) as $character) {
      $character = trim((string) $character);
      if ((isset(self::CHARACTERS[$character]) || preg_match('/^[a-z0-9_]+:[a-z0-9_]+$/', $character)) && $character !== $this->model) {
        $characters[] = $character;
      }
    }
    return [
      'size' => isset(self::SIZES[$size]) ? $size : 'medium',
      'colors' => $colors,
      'characters' => array_slice(array_values(array_unique($characters)), 0, 8),
    ];
  }

  /**
   * {@inheritdoc}
   */
  #[ActionMethod(adminLabel: new TranslatableMarkup('Set the voice'), pluralize: FALSE)]
  public function setVoice(array $voice): static {
    $this->voice = array_intersect_key($voice, self::DEFAULT_VOICE) + $this->voice;
    return $this;
  }

  /**
   * {@inheritdoc}
   */
  public function calculateDependencies() {
    parent::calculateDependencies();
    // A mind plugin comes from a module; the avatar needs it.
    $definition = \Drupal::service('plugin.manager.avatar_mind')->getDefinition($this->getMindId(), FALSE);
    if ($definition && !empty($definition['provider']) && $definition['provider'] !== 'avatar') {
      $this->addDependency('module', $definition['provider']);
    }
    foreach (array_unique([...$this->getPeopleSettings()['bundles'], ...$this->getKnowledgeSettings()['bundles']]) as $bundle) {
      $type = \Drupal::entityTypeManager()->getStorage('node_type')->load($bundle);
      if ($type) {
        $this->addDependency('config', $type->getConfigDependencyName());
      }
    }
    return $this;
  }

  /**
   * {@inheritdoc}
   *
   * A content type the avatar knows people or content from, or the module of
   * its mind, can go without the avatar going too: the content type is left
   * out, and the avatar answers with its own words (the scripted mind).
   */
  public function onDependencyRemoval(array $dependencies) {
    $changed = parent::onDependencyRemoval($dependencies);
    $removed = [];
    foreach ($dependencies['config'] ?? [] as $config) {
      $name = is_object($config) ? $config->getConfigDependencyName() : (string) $config;
      if (str_starts_with($name, 'node.type.')) {
        $removed[] = substr($name, strlen('node.type.'));
      }
    }
    if ($removed) {
      foreach (['people', 'knowledge'] as $setting) {
        $bundles = array_values(array_diff((array) ($this->{$setting}['bundles'] ?? []), $removed));
        if ($bundles !== array_values((array) ($this->{$setting}['bundles'] ?? []))) {
          $this->{$setting}['bundles'] = $bundles;
          $changed = TRUE;
        }
      }
    }
    $definition = \Drupal::service('plugin.manager.avatar_mind')->getDefinition($this->getMindId(), FALSE);
    if ($definition && in_array($definition['provider'] ?? '', $dependencies['module'] ?? [], TRUE)) {
      $this->mind = 'scripted';
      $this->mind_settings = [];
      $changed = TRUE;
    }
    return $changed;
  }

}
