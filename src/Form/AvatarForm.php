<?php

declare(strict_types=1);

namespace Drupal\avatar\Form;

use Drupal\avatar\AvatarBuilder;
use Drupal\avatar\AvatarCities;
use Drupal\avatar\AvatarMindManager;
use Drupal\avatar\AvatarScreen;
use Drupal\avatar\Entity\Avatar;
use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Component\Utility\UrlHelper;
use Drupal\Core\Entity\EntityForm;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Form\SubformState;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Adds and changes an avatar: who it is, its look, voice, abilities and mind.
 */
class AvatarForm extends EntityForm {

  /**
   * The mind plugin manager.
   */
  protected AvatarMindManager $mindManager;

  /**
   * The avatar builder.
   */
  protected AvatarBuilder $builder;

  /**
   * {@inheritdoc}
   */
  public static function create(ContainerInterface $container): static {
    $instance = parent::create($container);
    $instance->mindManager = $container->get('plugin.manager.avatar_mind');
    $instance->builder = $container->get('avatar.builder');
    $instance->setEntityTypeManager($container->get('entity_type.manager'));
    return $instance;
  }

  /**
   * {@inheritdoc}
   */
  public function form(array $form, FormStateInterface $form_state): array {
    $form = parent::form($form, $form_state);
    /** @var \Drupal\avatar\Entity\AvatarInterface $avatar */
    $avatar = $this->entity;
    // "Start a new avatar like Cora" in the studio: its look to begin with.
    $like = (string) $this->getRequest()->query->get('model', '');
    if ($avatar->isNew() && isset(AvatarInterface::CHARACTERS[$like]) && !$form_state->isRebuilding()) {
      $avatar->set('model', $like);
      $avatar->set('picture', $like);
    }
    $abilities = $avatar->getAbilities();
    $voice = $avatar->getVoice();
    $people = $avatar->getPeopleSettings();

    $form['label'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Name'),
      '#default_value' => $avatar->label(),
      '#required' => TRUE,
      '#maxlength' => 64,
    ];
    $form['id'] = [
      '#type' => 'machine_name',
      '#default_value' => $avatar->id(),
      '#machine_name' => ['exists' => [Avatar::class, 'load']],
      '#disabled' => !$avatar->isNew(),
    ];
    $form['status'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Enabled'),
      '#description' => $this->t('People with the "Talk to avatars" permission can talk to an enabled avatar.'),
      '#default_value' => $avatar->status(),
    ];
    $form['description'] = [
      '#type' => 'textarea',
      '#title' => $this->t('Description'),
      '#description' => $this->t('For site builders: what this avatar is for.'),
      '#default_value' => $avatar->getDescription(),
      '#rows' => 2,
    ];
    $form['persona'] = [
      '#type' => 'textarea',
      '#title' => $this->t('Persona'),
      '#description' => $this->t('Who the avatar is and how it talks, in a few sentences. Minds that use a language model take this as their brief.'),
      '#default_value' => $avatar->getPersona(),
      '#rows' => 4,
    ];
    $form['greeting'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Greeting'),
      '#description' => $this->t('What it says first.'),
      '#default_value' => $avatar->getGreeting(),
      '#maxlength' => 255,
    ];
    $form['model'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Model'),
      '#description' => $this->t('One that comes with the module: @characters. Or one another module ships, as <code>module:name</code>. Or the address of a VRM 1.0 file: <code>public://avatars/guide.vrm</code>, <code>/sites/default/files/guide.vrm</code> or an https address. Use a model whose license lets you show it.', ['@characters' => $this->characterList()]),
      '#default_value' => $avatar->getModel(),
      '#required' => TRUE,
      '#maxlength' => 512,
    ];
    $form['picture'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Picture'),
      '#description' => $this->t('The picture of one that comes with the module: @characters. Or of one another module ships, as <code>module:name</code>. Or the address of a square image: <code>public://avatars/guide.png</code>, <code>/sites/default/files/guide.png</code> or an https address. It shows beside the chat, and in place of the avatar where a browser cannot draw in 3D.', ['@characters' => $this->characterList()]),
      '#default_value' => $avatar->getPicture(),
      '#required' => TRUE,
      '#maxlength' => 512,
    ];

    $form['voice'] = [
      '#type' => 'details',
      '#title' => $this->t('Voice'),
      '#tree' => TRUE,
    ];
    $form['voice']['langcode'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Language'),
      '#description' => $this->t('A language code such as <code>en</code> or <code>en-GB</code>, for speaking and listening.'),
      '#default_value' => $voice['langcode'],
      '#size' => 12,
      '#maxlength' => 12,
    ];
    $form['voice']['name'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Browser voice'),
      '#description' => $this->t('The name of a voice the browser offers, such as "Google UK English Female". Empty uses the browser default for the language. Some browsers make online voices on the servers of their vendor.'),
      '#default_value' => $voice['name'],
      '#maxlength' => 128,
    ];
    $form['voice']['rate'] = [
      '#type' => 'number',
      '#title' => $this->t('Rate'),
      '#min' => 0.5,
      '#max' => 2,
      '#step' => 0.05,
      '#default_value' => $voice['rate'],
    ];
    $form['voice']['pitch'] = [
      '#type' => 'number',
      '#title' => $this->t('Pitch'),
      '#min' => 0,
      '#max' => 2,
      '#step' => 0.05,
      '#default_value' => $voice['pitch'],
    ];

    $look = $avatar->getLook();
    $form['look'] = [
      '#type' => 'details',
      '#title' => $this->t('Look'),
      '#tree' => TRUE,
      '#description' => $this->t('How big the avatar stands on the page and the colors of its parts. Each person may change them for themselves too, in its "Avatar and voice" menu.'),
    ];
    $form['look']['size'] = [
      '#type' => 'select',
      '#title' => $this->t('Size'),
      '#options' => [
        'small' => $this->t('Small'),
        'medium' => $this->t('Medium'),
        'large' => $this->t('Large'),
        'xl' => $this->t('Very big'),
        'huge' => $this->t('Huge'),
      ],
      '#default_value' => $look['size'],
    ];
    $form['look']['colors'] = [
      '#type' => 'textarea',
      '#title' => $this->t('Colors'),
      '#description' => $this->t('One part a line, with its color: <code>Hair | #ff8fab</code>. Parts of the characters that come with the module: @parts. Empty keeps the colors of the model.', ['@parts' => implode(', ', AvatarInterface::PARTS)]),
      '#default_value' => implode("\n", array_map(fn ($part, $color) => "$part | $color", array_keys($look['colors']), $look['colors'])),
      '#rows' => 4,
    ];
    $form['look']['characters'] = [
      '#type' => 'checkboxes',
      '#title' => $this->t('Other characters a person may pick'),
      '#description' => $this->t('Each person may switch to one of these in the "Avatar and voice" menu, such as the female of a male guide. The mind, voice and abilities stay the same.'),
      '#options' => $this->builder->availableCharacters(),
      '#default_value' => $look['characters'],
    ];

    $form['abilities'] = [
      '#type' => 'details',
      '#title' => $this->t('Abilities'),
      '#open' => TRUE,
      '#tree' => TRUE,
      '#description' => $this->t('A microphone or camera only ever turns on when the person presses its button, after the browser has asked them. Nothing is recorded.'),
    ];
    $form['abilities']['speaking'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Speaks its answers'),
      '#default_value' => $abilities['speaking'],
    ];
    $form['abilities']['moves'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Moves and gestures'),
      '#description' => $this->t('People who ask their system for reduced motion see it still.'),
      '#default_value' => $abilities['moves'],
    ];
    $form['abilities']['microphone'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Offers the microphone'),
      '#description' => $this->t('A "Hold to talk" button. Speech is recognized by the browser, which may send the audio to its vendor.'),
      '#default_value' => $abilities['microphone'],
    ];
    $form['abilities']['hands_free'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Offers keep listening'),
      '#description' => $this->t('Each phrase is sent when the person pauses, with no button held. Needs the microphone.'),
      '#default_value' => $abilities['hands_free'],
      '#states' => ['enabled' => [':input[name="abilities[microphone]"]' => ['checked' => TRUE]]],
    ];
    $form['abilities']['wake_word'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Offers listen for its name'),
      '#description' => $this->t('The microphone stays on, and only what is said with its name goes to it, such as "@name, what is a planet?". Its name alone makes it listen to the next phrase. Good in a room with people. Needs the microphone.', ['@name' => $avatar->label() ?: $this->t('Cora')]),
      '#default_value' => $abilities['wake_word'],
      '#states' => ['enabled' => [':input[name="abilities[microphone]"]' => ['checked' => TRUE]]],
    ];
    $form['abilities']['wake_names'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Other names it answers to'),
      '#description' => $this->t('Separated by commas, besides its name: a nickname, or its name as the browser may hear it.'),
      '#default_value' => $abilities['wake_names'],
      '#maxlength' => 255,
      '#states' => ['visible' => [':input[name="abilities[wake_word]"]' => ['checked' => TRUE]]],
    ];
    $form['abilities']['pause_ms'] = [
      '#type' => 'number',
      '#title' => $this->t('The pause that ends a phrase'),
      '#field_suffix' => $this->t('milliseconds'),
      '#description' => $this->t('In keep listening and listen for its name: how long a person may stop, to think, before what they said goes. 1200 is about a second.'),
      '#min' => 400,
      '#max' => 5000,
      '#step' => 100,
      '#default_value' => $abilities['pause_ms'],
      '#states' => ['enabled' => [':input[name="abilities[microphone]"]' => ['checked' => TRUE]]],
    ];
    $form['abilities']['space_to_talk'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Hold Space to talk'),
      '#description' => $this->t('Holding the Space bar anywhere on the page, outside a text field, works like holding "Hold to talk".'),
      '#default_value' => $abilities['space_to_talk'],
      '#states' => ['enabled' => [':input[name="abilities[microphone]"]' => ['checked' => TRUE]]],
    ];
    $form['abilities']['cameras'] = [
      '#type' => 'number',
      '#title' => $this->t('Cameras at once'),
      '#description' => $this->t('0 turns the cameras off. With more than one, a person can show the avatar several views, such as their face and their homework. Needs a mind that can see, and the "Show avatars something with a camera" permission.'),
      '#min' => 0,
      '#max' => AvatarInterface::MAX_CAMERAS,
      '#default_value' => $abilities['cameras'],
    ];
    $form['abilities']['camera_send'] = [
      '#type' => 'radios',
      '#title' => $this->t('When a camera picture goes to the avatar'),
      '#options' => [
        'on_request' => $this->t('Only when the person presses "Look"'),
        'each_message' => $this->t('With each message while a camera is on'),
      ],
      '#default_value' => $abilities['camera_send'],
    ];
    $form['abilities']['memories'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Remembers people'),
      '#description' => $this->t('It knows the people below and keeps short notes about them. People who may manage avatar memories can see, change and delete every note.'),
      '#default_value' => $abilities['memories'],
    ];
    $form['abilities']['memory_review'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Notes it makes itself wait for review'),
      '#description' => $this->t('Recommended where children talk to it: a parent or teacher approves a note before the avatar uses it.'),
      '#default_value' => $abilities['memory_review'],
    ];
    $form['abilities']['memory_days'] = [
      '#type' => 'number',
      '#title' => $this->t('Keep notes for'),
      '#field_suffix' => $this->t('days (0 keeps them until someone deletes them)'),
      '#min' => 0,
      '#default_value' => $abilities['memory_days'],
    ];
    $form['abilities']['board'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Board'),
      '#description' => $this->t('A board beside the avatar on its own page: it writes on it, such as the steps of an answer, and a person may draw on it; the drawing goes with their next message.'),
      '#default_value' => $abilities['board'],
    ];
    $form['abilities']['videos'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Videos'),
      '#description' => $this->t('It plays a video beside it on its own page: from YouTube (in its privacy mode), Vimeo, or a video file of this site. Nothing else plays.'),
      '#default_value' => $abilities['videos'],
    ];
    $form['abilities']['browser'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Browser'),
      '#description' => $this->t('It opens a page beside it on its own page: a page of this site, or of one of the sites below.'),
      '#default_value' => $abilities['browser'],
    ];
    $form['abilities']['browser_sites'] = [
      '#type' => 'textarea',
      '#title' => $this->t('Other sites the browser may open'),
      '#description' => $this->t('One site a line, such as <code>drupal.org</code>; its subdomains too. Only https pages open. Many sites do not let themselves be shown inside another page: the browser offers to open them in a new tab.'),
      '#default_value' => $abilities['browser_sites'],
      '#rows' => 3,
      '#states' => ['visible' => [':input[name="abilities[browser]"]' => ['checked' => TRUE]]],
    ];
    $form['abilities']['cities'] = [
      '#type' => 'checkbox',
      '#title' => $this->t('Cities in 3D'),
      '#description' => $this->t('It flies to a city beside it on its own page, in 3D, such as Paris or Amman: @count well-known cities. The map comes from OpenFreeMap and OpenStreetMap; no key is needed and the city names do not leave the site.', ['@count' => count(AvatarCities::CITIES)]),
      '#default_value' => $abilities['cities'],
    ];

    $types = [];
    foreach ($this->entityTypeManager->getStorage('node_type')->loadMultiple() as $type) {
      $types[$type->id()] = $type->label();
    }
    $form['people'] = [
      '#type' => 'details',
      '#title' => $this->t('People it knows'),
      '#tree' => TRUE,
      '#open' => !empty($people['bundles']),
    ];
    $form['people']['bundles'] = [
      '#type' => 'checkboxes',
      '#title' => $this->t('Content types that are people'),
      '#options' => $types,
      '#default_value' => $people['bundles'],
    ];
    $form['people']['relation_field'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Relation or role field'),
      '#description' => $this->t('The machine name of a field such as <code>field_relation</code>: a list, a term reference or text.'),
      '#default_value' => $people['relation_field'],
    ];
    $form['people']['birth_date_field'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Birth date or age field'),
      '#description' => $this->t('A date field, from which the age is worked out each day, or a number field holding the age.'),
      '#default_value' => $people['birth_date_field'],
    ];
    $form['people']['about_field'] = [
      '#type' => 'textfield',
      '#title' => $this->t('About field'),
      '#default_value' => $people['about_field'],
    ];

    $form['knowledge'] = [
      '#type' => 'details',
      '#title' => $this->t('What it may look up'),
      '#tree' => TRUE,
      '#open' => !empty($avatar->getKnowledgeSettings()['bundles']),
    ];
    $form['knowledge']['bundles'] = [
      '#type' => 'checkboxes',
      '#title' => $this->t('Content types it may look up and read'),
      '#description' => $this->t('A mind that uses tools can find and read this content, as the person talking may see it: homework and materials, policies, questions and answers.'),
      '#options' => $types,
      '#default_value' => $avatar->getKnowledgeSettings()['bundles'],
    ];

    $mind_id = $form_state->getValue('mind') ?: $avatar->getMindId();
    $form['mind'] = [
      '#type' => 'select',
      '#title' => $this->t('Mind'),
      '#description' => $this->t('What decides how the avatar answers.'),
      '#options' => $this->mindManager->getOptions(),
      '#default_value' => $mind_id,
      '#required' => TRUE,
      '#ajax' => [
        'callback' => '::mindSettingsAjax',
        'wrapper' => 'avatar-mind-settings',
      ],
    ];
    $form['mind_settings'] = [
      '#type' => 'container',
      '#tree' => TRUE,
      '#attributes' => ['id' => 'avatar-mind-settings'],
    ];
    if ($this->mindManager->hasDefinition($mind_id)) {
      $mind = $this->mindManager->createInstance($mind_id, $mind_id === $avatar->getMindId() ? $avatar->getMindSettings() : []);
      $subform_state = SubformState::createForSubform($form['mind_settings'], $form, $form_state);
      $form['mind_settings'] = $mind->buildConfigurationForm($form['mind_settings'], $subform_state);
      $definition = $this->mindManager->getDefinition($mind_id);
      if (!empty($definition['description'])) {
        $form['mind_settings']['#prefix'] = '<p>' . $definition['description'] . '</p>';
      }
      if (!$mind->isReady()) {
        $form['mind_settings']['not_ready'] = [
          '#type' => 'item',
          '#markup' => $this->t('This mind is not ready yet: see its settings.'),
          '#weight' => -100,
        ];
      }
    }
    return $form;
  }

  /**
   * Rebuilds the mind settings when another mind is chosen.
   */
  public function mindSettingsAjax(array $form, FormStateInterface $form_state): array {
    return $form['mind_settings'];
  }

  /**
   * {@inheritdoc}
   */
  public function validateForm(array &$form, FormStateInterface $form_state): void {
    foreach (preg_split('/\R/', (string) $form_state->getValue(['look', 'colors'])) as $line) {
      if (trim($line) === '') {
        continue;
      }
      [$part, $color] = array_map('trim', explode('|', $line, 2)) + [1 => ''];
      if ($part === '' || !preg_match('/^#[0-9a-f]{6}$/i', $color)) {
        $form_state->setErrorByName('look][colors', $this->t('Each color line is a part and a color, such as <code>Hair | #ff8fab</code>: "@line" is not.', ['@line' => $line]));
        break;
      }
    }
    foreach (AvatarScreen::siteEntries((string) $form_state->getValue(['abilities', 'browser_sites'])) as $entry) {
      if (AvatarScreen::site($entry) === NULL) {
        $form_state->setErrorByName('abilities][browser_sites', $this->t('Each site is a host with a dot, such as <code>drupal.org</code>: "@line" is not.', ['@line' => $entry]));
        break;
      }
    }
    parent::validateForm($form, $form_state);
    $model = trim((string) $form_state->getValue('model'));
    if (!isset(AvatarInterface::CHARACTERS[$model]) && !$this->builder->characterModule($model)) {
      $path = parse_url($model, PHP_URL_PATH) ?: $model;
      if (!preg_match('/\.(vrm|glb)$/i', $path)) {
        $form_state->setErrorByName('model', $this->t('The model is one that comes with the module (@characters) or the address of a .vrm or .glb file.', ['@characters' => $this->characterList()]));
      }
      elseif (UrlHelper::isExternal($model) && !str_starts_with($model, 'https://')) {
        $form_state->setErrorByName('model', $this->t('A model on another site needs an https address.'));
      }
    }
    $picture = trim((string) $form_state->getValue('picture'));
    if (!isset(AvatarInterface::CHARACTERS[$picture]) && !$this->builder->characterModule($picture)) {
      $path = parse_url($picture, PHP_URL_PATH) ?: $picture;
      if (!preg_match('/\.(png|jpe?g|gif|webp|svg)$/i', $path)) {
        $form_state->setErrorByName('picture', $this->t('The picture is one that comes with the module (@characters) or the address of a .png, .jpg, .gif, .webp or .svg file.', ['@characters' => $this->characterList()]));
      }
      elseif (UrlHelper::isExternal($picture) && !str_starts_with($picture, 'https://')) {
        $form_state->setErrorByName('picture', $this->t('A picture on another site needs an https address.'));
      }
    }
    $mind_id = (string) $form_state->getValue('mind');
    if ($this->mindManager->hasDefinition($mind_id) && isset($form['mind_settings'])) {
      $mind = $this->mindManager->createInstance($mind_id, []);
      $mind->validateConfigurationForm($form['mind_settings'], SubformState::createForSubform($form['mind_settings'], $form, $form_state));
    }
  }

  /**
   * {@inheritdoc}
   */
  public function submitForm(array &$form, FormStateInterface $form_state): void {
    parent::submitForm($form, $form_state);
    /** @var \Drupal\avatar\Entity\AvatarInterface $avatar */
    $avatar = $this->entity;
    $mind_id = (string) $form_state->getValue('mind');
    $settings = [];
    if ($this->mindManager->hasDefinition($mind_id)) {
      $mind = $this->mindManager->createInstance($mind_id, $mind_id === $avatar->getMindId() ? $avatar->getMindSettings() : []);
      $mind->submitConfigurationForm($form['mind_settings'], SubformState::createForSubform($form['mind_settings'], $form, $form_state));
      $settings = $mind->getConfiguration();
    }
    $avatar->setMind($mind_id, $settings);
  }

  /**
   * {@inheritdoc}
   */
  protected function copyFormValuesToEntity($entity, array $form, FormStateInterface $form_state): void {
    $values = $form_state->getValues();
    $entity->set('label', trim((string) $values['label']));
    if ($entity->isNew()) {
      $entity->set('id', $values['id']);
    }
    $entity->setStatus((bool) $values['status']);
    $entity->set('description', trim((string) $values['description']));
    $entity->set('persona', trim((string) $values['persona']));
    $entity->set('greeting', trim((string) $values['greeting']));
    $entity->set('model', trim((string) $values['model']));
    $entity->set('picture', trim((string) $values['picture']));
    $entity->set('voice', [
      'langcode' => trim((string) $values['voice']['langcode']) ?: 'en',
      'name' => trim((string) $values['voice']['name']),
      'rate' => (float) $values['voice']['rate'],
      'pitch' => (float) $values['voice']['pitch'],
    ]);
    $colors = [];
    foreach (preg_split('/\R/', (string) ($values['look']['colors'] ?? '')) as $line) {
      [$part, $color] = array_map('trim', explode('|', $line, 2)) + [1 => ''];
      if ($part !== '' && preg_match('/^#[0-9a-f]{6}$/i', $color)) {
        $colors[$part] = strtolower($color);
      }
    }
    $entity->set('look', [
      'size' => (string) ($values['look']['size'] ?? 'medium'),
      'colors' => $colors,
      'characters' => array_values(array_filter((array) ($values['look']['characters'] ?? []))),
    ]);
    $abilities = $values['abilities'];
    $entity->set('abilities', [
      'speaking' => (bool) $abilities['speaking'],
      'microphone' => (bool) $abilities['microphone'],
      'hands_free' => (bool) $abilities['microphone'] && (bool) $abilities['hands_free'],
      'wake_word' => (bool) $abilities['microphone'] && (bool) $abilities['wake_word'],
      'wake_names' => trim((string) $abilities['wake_names']),
      'pause_ms' => max(400, min(5000, (int) $abilities['pause_ms'])),
      'space_to_talk' => (bool) $abilities['microphone'] && (bool) $abilities['space_to_talk'],
      'cameras' => max(0, min(AvatarInterface::MAX_CAMERAS, (int) $abilities['cameras'])),
      'camera_send' => $abilities['camera_send'] === 'each_message' ? 'each_message' : 'on_request',
      'moves' => (bool) $abilities['moves'],
      'memories' => (bool) $abilities['memories'],
      'memory_review' => (bool) $abilities['memory_review'],
      'memory_days' => max(0, (int) $abilities['memory_days']),
      'board' => (bool) $abilities['board'],
      'videos' => (bool) $abilities['videos'],
      'browser' => (bool) $abilities['browser'],
      'browser_sites' => trim((string) $abilities['browser_sites']),
      'cities' => (bool) $abilities['cities'],
    ]);
    $people = $values['people'];
    $entity->set('people', [
      'bundles' => array_values(array_filter($people['bundles'])),
      'relation_field' => trim((string) $people['relation_field']),
      'birth_date_field' => trim((string) $people['birth_date_field']),
      'about_field' => trim((string) $people['about_field']),
    ]);
    $entity->set('knowledge', [
      'bundles' => array_values(array_filter($values['knowledge']['bundles'] ?? [])),
    ]);
  }

  /**
   * {@inheritdoc}
   */
  public function save(array $form, FormStateInterface $form_state): int {
    $result = parent::save($form, $form_state);
    $this->messenger()->addStatus($result === SAVED_NEW
      ? $this->t('The avatar %label is added.', ['%label' => $this->entity->label()])
      : $this->t('The avatar %label is saved.', ['%label' => $this->entity->label()]));
    $form_state->setRedirectUrl($this->entity->toUrl('collection'));
    return $result;
  }

  /**
   * The keywords of the avatars that come with the module, with their names.
   */
  protected function characterList(): string {
    $items = [];
    foreach (AvatarInterface::CHARACTERS as $keyword => $name) {
      $items[] = $keyword . ' (' . $name . ')';
    }
    return implode(', ', $items);
  }

}
