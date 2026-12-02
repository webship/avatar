<?php

declare(strict_types=1);

namespace Drupal\avatar\Hook;

use Drupal\avatar\AvatarBuilder;
use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\Core\Extension\Requirement\RequirementSeverity;
use Drupal\Core\Hook\Attribute\Hook;
use Drupal\Core\StringTranslation\StringTranslationTrait;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Says on the status report where the 3D avatars load their libraries from.
 */
class AvatarRequirements {

  use StringTranslationTrait;

  /**
   * Constructs the requirements.
   */
  public function __construct(
    protected readonly ConfigFactoryInterface $configFactory,
    #[Autowire(param: 'app.root')]
    protected readonly string $appRoot,
  ) {}

  /**
   * Implements hook_runtime_requirements().
   */
  #[Hook('runtime_requirements')]
  public function runtime(): array {
    $mode = (string) ($this->configFactory->get('avatar.settings')->get('libraries') ?: 'auto');
    $local = is_file($this->appRoot . '/libraries/three/build/three.module.min.js')
      && is_file($this->appRoot . '/libraries/three-vrm/lib/three-vrm.module.min.js');
    $versions = [
      '@three' => AvatarBuilder::THREE_VERSION,
      '@vrm' => AvatarBuilder::THREE_VRM_VERSION,
    ];
    $requirement = ['title' => $this->t('Avatar 3D libraries')];
    if ($mode === 'local' && !$local) {
      $requirement['value'] = $this->t('Missing');
      $requirement['description'] = $this->t('The avatar settings ask for local copies, but /libraries/three and /libraries/three-vrm are not complete, so the 3D avatars cannot be drawn. Add three.js @three and three-vrm @vrm there, or let the avatars use the CDN.', $versions);
      $requirement['severity'] = RequirementSeverity::Error;
    }
    elseif ($mode !== 'cdn' && $local) {
      $requirement['value'] = $this->t('Local copies');
      $requirement['description'] = $this->t('three.js and three-vrm load from /libraries. The avatars are written for three.js @three and three-vrm @vrm.', $versions);
      $requirement['severity'] = RequirementSeverity::OK;
    }
    else {
      $requirement['value'] = $this->t('CDN');
      $requirement['description'] = $this->t("three.js @three and three-vrm @vrm load from the jsDelivr CDN, so visitors' browsers ask jsDelivr for them. To serve them from this site, put copies in /libraries/three and /libraries/three-vrm.", $versions);
      $requirement['severity'] = RequirementSeverity::Info;
    }
    return ['avatar_libraries' => $requirement];
  }

}
