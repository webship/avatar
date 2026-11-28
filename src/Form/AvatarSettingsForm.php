<?php

declare(strict_types=1);

namespace Drupal\avatar\Form;

use Drupal\avatar\AvatarBuilder;
use Drupal\Core\Form\ConfigFormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Form\RedundantEditableConfigNamesTrait;

/**
 * Where the browser loads the 3D libraries from.
 */
class AvatarSettingsForm extends ConfigFormBase {

  use RedundantEditableConfigNamesTrait;

  /**
   * {@inheritdoc}
   */
  public function getFormId(): string {
    return 'avatar_settings';
  }

  /**
   * {@inheritdoc}
   */
  public function buildForm(array $form, FormStateInterface $form_state): array {
    $form['libraries'] = [
      '#type' => 'radios',
      '#title' => $this->t('3D libraries'),
      '#config_target' => 'avatar.settings:libraries',
      '#options' => [
        'auto' => $this->t('From this site when they are in /libraries, otherwise from the jsDelivr CDN'),
        'local' => $this->t('From this site only'),
        'cdn' => $this->t('From the jsDelivr CDN'),
      ],
      '#description' => $this->t('Avatars draw with three.js @three and @pixiv/three-vrm @vrm. To serve them from this site, so that the browsers of visitors make no request to the CDN, put the <code>build</code> and <code>examples/jsm</code> folders of three.js in <code>/libraries/three</code>, and <code>three-vrm/lib</code> in <code>/libraries/three-vrm</code>.', [
        '@three' => AvatarBuilder::THREE_VERSION,
        '@vrm' => AvatarBuilder::THREE_VRM_VERSION,
      ]),
    ];
    return parent::buildForm($form, $form_state);
  }

}
