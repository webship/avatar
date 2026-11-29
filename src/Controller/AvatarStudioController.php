<?php

declare(strict_types=1);

namespace Drupal\avatar\Controller;

use Drupal\avatar\AvatarBuilder;
use Drupal\avatar\AvatarReply;
use Drupal\avatar\Entity\AvatarInterface;
use Drupal\avatar\Entity\AvatarMove;
use Drupal\Component\Serialization\Exception\InvalidDataTypeException;
use Drupal\Component\Serialization\Yaml;
use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Link;
use Drupal\Core\Url;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;

/**
 * The avatar studio: see an avatar, try its moves, start new avatars.
 */
class AvatarStudioController extends ControllerBase {

  public function __construct(
    protected AvatarBuilder $builder,
  ) {}

  /**
   * The studio page.
   */
  public function studio(): array {
    $avatars = [];
    foreach ($this->entityTypeManager()->getStorage('avatar')->loadMultiple() as $avatar) {
      if ($avatar instanceof AvatarInterface) {
        $avatars[$avatar->id()] = [
          'label' => $avatar->label(),
          'model' => $this->builder->modelAddress($avatar),
        ];
      }
    }
    $moves = $this->entityTypeManager()->getStorage('avatar_move')->loadByProperties(['status' => TRUE]);

    $build = [
      '#attributes' => ['class' => ['avatar-studio']],
      '#type' => 'container',
      '#cache' => ['tags' => ['config:avatar_list', 'config:avatar_move_list']],
    ];
    $build['intro'] = [
      '#markup' => '<p>' . $this->t('See an avatar on its stage, try every move it can make, add moves of your own, and start new avatars from the ones that come with the module.') . '</p>',
    ];
    $build['layout'] = [
      '#type' => 'container',
      '#attributes' => ['class' => ['avatar-studio__layout']],
    ];
    $build['layout']['stage'] = [
      '#type' => 'container',
      '#attributes' => ['class' => ['avatar-studio__panel']],
      'avatar' => [
        '#type' => 'select',
        '#title' => $this->t('Avatar'),
        '#options' => array_map(static fn ($a) => $a['label'], $avatars),
        '#attributes' => ['class' => ['avatar-studio__avatar']],
      ],
      'canvas' => [
        '#markup' => '<canvas class="avatar-studio__stage" width="480" height="480" aria-label="' . $this->t('The avatar on its stage') . '"></canvas>',
        '#allowed_tags' => ['canvas'],
      ],
      'message' => ['#markup' => '<p class="avatar-studio__message" role="status"></p>'],
    ];

    $buttons = static fn (array $names) => array_map(static fn ($name, $label) => [
      '#type' => 'html_tag',
      '#tag' => 'button',
      '#value' => $label,
      '#attributes' => [
        'type' => 'button',
        'class' => ['button', 'button--small', 'avatar-studio__move'],
        'data-move' => $name,
      ],
    ], array_keys($names), $names);
    $names = ['hatoff' => $this->t('Hat off'), 'thumbsup' => $this->t('Thumbs up')];
    $built_in = array_combine(AvatarReply::GESTURES, array_map(static fn ($g) => $names[$g] ?? ucfirst($g), AvatarReply::GESTURES));
    $own = array_map(static fn ($m) => $m->label(), $moves);
    $build['layout']['moves'] = [
      '#type' => 'container',
      '#attributes' => ['class' => ['avatar-studio__panel']],
      'built_in' => [
        '#type' => 'fieldset',
        '#title' => $this->t('Gestures that come with the module'),
        'buttons' => $buttons($built_in),
      ],
      'own' => [
        '#type' => 'fieldset',
        '#title' => $this->t('Moves of your own'),
        'buttons' => $own ? $buttons($own) : ['#markup' => '<p>' . $this->t('None yet.') . '</p>'],
        'add' => Link::fromTextAndUrl($this->t('Add a move'), Url::fromRoute('entity.avatar_move.add_form'))->toRenderable() + [
          '#attributes' => ['class' => ['button', 'button--primary', 'button--small']],
        ],
        'manage' => Link::fromTextAndUrl($this->t('Manage moves'), Url::fromRoute('entity.avatar_move.collection'))->toRenderable() + [
          '#attributes' => ['class' => ['button', 'button--small']],
        ],
      ],
    ];

    // New avatars from the ones that come with the module.
    $base = base_path() . $this->moduleHandler()->getModule('avatar')->getPath();
    $build['characters'] = [
      '#type' => 'fieldset',
      '#title' => $this->t('Start a new avatar'),
      '#attributes' => ['class' => ['avatar-studio__characters']],
    ];
    foreach (AvatarInterface::CHARACTERS as $keyword => $name) {
      $build['characters'][$keyword] = [
        '#type' => 'link',
        '#title' => [
          '#markup' => '<img src="' . $base . '/images/' . $keyword . '-face.png" alt="" width="96" height="96"><span>' . $this->t('Like @name', ['@name' => $name]) . '</span>',
          '#allowed_tags' => ['img', 'span'],
        ],
        '#url' => Url::fromRoute('entity.avatar.add_form', [], ['query' => ['model' => $keyword]]),
        '#attributes' => ['class' => ['avatar-studio__character']],
      ];
    }

    $build['#attached']['library'][] = 'avatar/studio';
    $build['#attached']['drupalSettings']['avatarStudio'] = [
      'stage' => $this->builder->stageUrl(),
      'avatars' => $avatars,
      'moves' => $this->builder->moves(),
    ];
    $this->builder->attachImportMap($build);
    return $build;
  }

  /**
   * Cleans keyframes for the preview of a move not saved yet.
   */
  public function preview(Request $request): JsonResponse {
    $data = json_decode((string) $request->getContent(), TRUE) ?: [];
    try {
      $keyframes = Yaml::decode((string) ($data['keyframes'] ?? ''));
    }
    catch (InvalidDataTypeException $e) {
      return new JsonResponse(['error' => (string) $this->t('The keyframes are not valid YAML.')], 422);
    }
    return new JsonResponse([
      'duration' => max(0.5, min(10.0, (float) ($data['duration'] ?? 2))),
      'keyframes' => AvatarMove::cleanKeyframes(is_array($keyframes) ? $keyframes : []),
    ]);
  }

}
