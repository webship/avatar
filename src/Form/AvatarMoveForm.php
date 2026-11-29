<?php

declare(strict_types=1);

namespace Drupal\avatar\Form;

use Drupal\avatar\AvatarBuilder;
use Drupal\avatar\AvatarReply;
use Drupal\avatar\Entity\AvatarMove;
use Drupal\avatar\Entity\AvatarMoveInterface;
use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Component\Serialization\Exception\InvalidDataTypeException;
use Drupal\Component\Serialization\Yaml;
use Drupal\Core\Entity\EntityForm;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Url;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Adds and changes a move of the site's own, with a preview on a stage.
 */
class AvatarMoveForm extends EntityForm {

  /**
   * The avatar builder.
   */
  protected AvatarBuilder $builder;

  /**
   * {@inheritdoc}
   */
  public static function create(ContainerInterface $container): static {
    $form = parent::create($container);
    $form->builder = $container->get('avatar.builder');
    return $form;
  }

  /**
   * {@inheritdoc}
   */
  public function form(array $form, FormStateInterface $form_state): array {
    $form = parent::form($form, $form_state);
    /** @var \Drupal\avatar\Entity\AvatarMoveInterface $move */
    $move = $this->entity;

    $form['label'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Name'),
      '#default_value' => $move->label(),
      '#required' => TRUE,
      '#maxlength' => 64,
    ];
    $form['id'] = [
      '#type' => 'machine_name',
      '#default_value' => $move->id(),
      '#machine_name' => ['exists' => [AvatarMove::class, 'load']],
      '#disabled' => !$move->isNew(),
      '#description' => $this->t('The gesture name a mind gives to make the move. It cannot be the name of a gesture that comes with the module.'),
    ];
    $form['description'] = [
      '#type' => 'textfield',
      '#title' => $this->t('What it is for'),
      '#default_value' => $move->getDescription(),
      '#maxlength' => 255,
      '#description' => $this->t('A mind that picks gestures reads it, such as "a happy dance for a birthday".'),
    ];
    $form['duration'] = [
      '#type' => 'number',
      '#title' => $this->t('How long it takes'),
      '#field_suffix' => $this->t('seconds'),
      '#min' => 0.5,
      '#max' => 10,
      '#step' => 0.1,
      '#default_value' => $move->isNew() ? 2 : $move->getDuration(),
      '#required' => TRUE,
    ];
    $example = $move->isNew() ? $this->example() : $move->getKeyframes();
    $form['keyframes'] = [
      '#type' => 'textarea',
      '#title' => $this->t('Keyframes'),
      '#rows' => 18,
      '#default_value' => Yaml::encode($this->trim($example)),
      '#required' => TRUE,
      '#attributes' => ['class' => ['avatar-move-keyframes'], 'spellcheck' => 'false'],
      '#description' => $this->t('In YAML: each keyframe is a point of the move, from 0 (its start) to 1 (its end), and the move starts and ends at rest. <em>bones</em> turn round x, y and z, in radians (at most @max): @bones. <em>face</em> shows expressions from 0 to 1: @faces. <em>hands</em> take a shape: @hands.', [
        '@max' => AvatarMoveInterface::MAX_TURN,
        '@bones' => implode(', ', AvatarMoveInterface::BONES),
        '@faces' => implode(', ', AvatarMoveInterface::FACES),
        '@hands' => implode(', ', AvatarMoveInterface::HANDS),
      ]),
    ];

    // The preview: the move on an avatar's stage, before it is saved.
    $avatars = [];
    foreach ($this->entityTypeManager->getStorage('avatar')->loadMultiple() as $avatar) {
      if ($avatar instanceof AvatarInterface) {
        $avatars[$avatar->id()] = [
          'label' => $avatar->label(),
          'model' => $this->builder->modelAddress($avatar),
        ];
      }
    }
    $form['preview'] = [
      '#type' => 'details',
      '#title' => $this->t('Try it'),
      '#open' => TRUE,
      '#attributes' => ['class' => ['avatar-studio', 'avatar-studio--preview']],
      'avatar' => [
        '#type' => 'select',
        '#title' => $this->t('On'),
        '#options' => array_map(static fn ($a) => $a['label'], $avatars),
        '#attributes' => ['class' => ['avatar-studio__avatar']],
      ],
      'stage' => [
        '#markup' => '<canvas class="avatar-studio__stage" width="480" height="420" aria-label="' . $this->t('The avatar, making the move') . '"></canvas>',
        '#allowed_tags' => ['canvas'],
      ],
      'play' => [
        '#type' => 'button',
        '#value' => $this->t('Play the move'),
        '#attributes' => ['class' => ['avatar-studio__preview']],
        '#executes_submit_callback' => FALSE,
        '#limit_validation_errors' => [],
      ],
      'message' => [
        '#markup' => '<p class="avatar-studio__message" role="status"></p>',
      ],
    ];
    $form['#attached']['library'][] = 'avatar/studio';
    $form['#attached']['drupalSettings']['avatarStudio'] = [
      'stage' => $this->builder->stageUrl(),
      'avatars' => $avatars,
      'moves' => $this->builder->moves(),
      'previewUrl' => Url::fromRoute('avatar.move_preview')->toString(),
      'tokenUrl' => Url::fromRoute('system.csrftoken')->toString(),
    ];
    $this->builder->attachImportMap($form);
    return $form;
  }

  /**
   * {@inheritdoc}
   */
  public function validateForm(array &$form, FormStateInterface $form_state): void {
    parent::validateForm($form, $form_state);
    if ($this->entity->isNew() && in_array($form_state->getValue('id'), AvatarReply::GESTURES, TRUE)) {
      $form_state->setErrorByName('id', $this->t('%name is a gesture that comes with the module: pick another name.', ['%name' => $form_state->getValue('id')]));
    }
    try {
      $keyframes = Yaml::decode((string) $form_state->getValue('keyframes'));
    }
    catch (InvalidDataTypeException $e) {
      $form_state->setErrorByName('keyframes', $this->t('The keyframes are not valid YAML: @message', ['@message' => $e->getMessage()]));
      return;
    }
    $moving = static fn ($f) => $f['bones'] || $f['face'] || $f['hands'];
    if (!is_array($keyframes) || !array_filter(AvatarMove::cleanKeyframes($keyframes), $moving)) {
      $form_state->setErrorByName('keyframes', $this->t('Give at least one keyframe that turns a bone, shows an expression or shapes a hand.'));
    }
  }

  /**
   * {@inheritdoc}
   */
  protected function copyFormValuesToEntity(EntityInterface $entity, array $form, FormStateInterface $form_state): void {
    $values = $form_state->getValues();
    $entity->set('label', trim((string) $values['label']));
    if ($entity->isNew()) {
      $entity->set('id', $values['id']);
    }
    $entity->set('description', trim((string) $values['description']));
    $entity->set('duration', max(0.5, min(10.0, (float) $values['duration'])));
    try {
      $keyframes = Yaml::decode((string) $values['keyframes']);
    }
    catch (InvalidDataTypeException $e) {
      $keyframes = [];
    }
    $entity->set('keyframes', AvatarMove::cleanKeyframes(is_array($keyframes) ? $keyframes : []));
  }

  /**
   * {@inheritdoc}
   */
  public function save(array $form, FormStateInterface $form_state): int {
    $status = parent::save($form, $form_state);
    $args = ['%label' => $this->entity->label(), '%id' => $this->entity->id()];
    $this->messenger()->addStatus($status === SAVED_NEW
      ? $this->t('The move %label was added. Avatars can make it now, as the gesture %id.', $args)
      : $this->t('The move %label was saved.', $args));
    $form_state->setRedirectUrl($this->entity->toUrl('collection'));
    return $status;
  }

  /**
   * A first move to start from: a little happy jump with both arms up.
   */
  protected function example(): array {
    return [
      [
        'at' => 0.3,
        'bones' => ['leftUpperArm' => [0, 0, 1.2], 'rightUpperArm' => [0, 0, -1.2], 'spine' => [-0.1, 0, 0]],
        'face' => ['happy' => 1],
        'hands' => ['left' => 'open', 'right' => 'open'],
      ],
      [
        'at' => 0.6,
        'bones' => ['leftUpperArm' => [0, 0, 1.5], 'rightUpperArm' => [0, 0, -1.5], 'head' => [-0.15, 0, 0]],
        'face' => ['happy' => 1, 'surprised' => 0.3],
        'hands' => ['left' => 'peace', 'right' => 'peace'],
      ],
    ];
  }

  /**
   * Leaves out what a keyframe does not use, so the YAML stays short.
   */
  protected function trim(array $keyframes): array {
    $used = static fn ($value, $key) => $key === 'at' || $value !== [];
    return array_map(static fn ($frame) => array_filter($frame, $used, ARRAY_FILTER_USE_BOTH), $keyframes);
  }

}
