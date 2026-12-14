#!/usr/bin/env python3
"""Builds test/fixtures/demo.lightkeyproj: a small Lightkey project that follows the class schemas
documented in github.com/jimhoggey/Lightkey-Skill (MIT). Used by the import tests until a real
project from the venue is available. Run: python3 scripts/make-lightkey-fixture.py"""

import math
import plistlib
import uuid
from pathlib import Path
from plistlib import UID

objects = ['$null']
classes = {}


def add(value):
    objects.append(value)
    return UID(len(objects) - 1)


def cls(name, chain=None):
    if name not in classes:
        classes[name] = add({'$classname': name, '$classes': chain or [name, 'NSObject']})
    return classes[name]


def text(value):
    return add(value)  # names are raw plist strings in Lightkey files


def mstring(value):
    return add({'NS.string': value, '$class': cls('NSMutableString', ['NSMutableString', 'NSString', 'NSObject'])})


def nsuuid(value):
    return add({'NS.uuidbytes': uuid.UUID(value).bytes, '$class': cls('NSUUID')})


def array(items, name='NSArray'):
    return add({'NS.objects': list(items), '$class': cls(name)})


def nsset(items):
    return add({'NS.objects': list(items), '$class': cls('NSSet')})


def dictionary(pairs):
    keys = [add(key) for key in pairs]
    return add({'NS.keys': keys, 'NS.objects': list(pairs.values()), '$class': cls('NSDictionary')})


def color(r, g, b):
    r16, g16, b16 = (round(v * 65535) for v in (r, g, b))
    return b16 | (g16 << 16) | (r16 << 32)


EMPTY = array([])
EMPTY_DICT = dictionary({})

U_PAR = '11111111-1111-4111-8111-111111111111'
U_HEAD = '22222222-2222-4222-8222-222222222222'
U_HAZE = '33333333-3333-4333-8333-333333333333'
F = {
    'par1': 'A0000000-0000-4000-8000-000000000001', 'par2': 'A0000000-0000-4000-8000-000000000002',
    'mh1': 'B0000000-0000-4000-8000-000000000001', 'haze': 'C0000000-0000-4000-8000-000000000001',
}


def setting(start, end, params):
    old = add({'$0': start - 256 if start > 127 else start, '$1': -1 if end == 255 else (end - 256 if end > 127 else end),
               '$class': cls('_NSKeyedCoderOldStyleArray')})
    return add({'$0': old, 'params': dictionary(params), '$class': cls('LXSetting')})


def capability(kind, channel, settings=None, extra=None):
    body = {'channel': channel, 'settings': array(settings or [setting(0, 255, {'continuous': add(True)})]),
            '$class': cls(kind, [kind, 'LXCapability', 'NSObject'])}
    body.update(extra or {})
    return add(body)


def profile(uid, manufacturer, name, personalities):
    return add({'UUID': nsuuid(uid), 'manufacturer': text(manufacturer), 'name': text(name),
                'personalities': array(personalities), '$class': cls('LXFixtureProfile')})


def personality(name, caps):
    return add({'name': text(name), 'capabilities': array(caps), '$class': cls('LXPersonality')})


par = profile(U_PAR, 'Eurolite', 'LED PAR-56 RGB', [personality('5 Kanäle', [
    capability('LXIntensityCapability', 0),
    capability('LXColorComponentCapability', 1, extra={'component': 0}),
    capability('LXColorComponentCapability', 2, extra={'component': 1}),
    capability('LXColorComponentCapability', 3, extra={'component': 2}),
    capability('LXShutterStrobeCapability', 4, [setting(0, 5, {'mode': add(1)}), setting(6, 255, {'mode': add(2)})]),
])])
head = profile(U_HEAD, 'Stairville', 'MH-100 Beam', [personality('11 Kanäle', [
    capability('LXPanCapability', 0, extra={'range': add(540.0)}),
    capability('LXPanFineCapability', 1),
    capability('LXTiltCapability', 2, extra={'range': add(270.0)}),
    capability('LXTiltFineCapability', 3),
    capability('LXPanTiltSpeedCapability', 4),
    capability('LXIntensityCapability', 5),
    capability('LXShutterStrobeCapability', 6, [setting(0, 3, {'mode': add(1)}), setting(4, 255, {'mode': add(2)})]),
    capability('LXColorComponentCapability', 7, extra={'component': 0}),
    capability('LXColorComponentCapability', 8, extra={'component': 1}),
    capability('LXColorComponentCapability', 9, extra={'component': 2}),
    capability('LXZoomCapability', 10),
])])
# Custom channels stored in reverse order on purpose: Lightkey addresses them sorted by channel.
haze = profile(U_HAZE, 'Antari', 'HZ-500', [personality('2 Kanäle', [
    capability('LXCustomCapability', 1, extra={'customName': text('Fan Speed')}),
    capability('LXCustomCapability', 0, [setting(0, 9, {'name': text('Off')}), setting(10, 127, {'name': text('Output Low')}),
                                         setting(128, 255, {'name': text('Output High')})],
               extra={'customName': text('Haze')}),
])])

universe = add({'name': text('Universe 1'), 'UUID': nsuuid('D0000000-0000-4000-8000-000000000001'), 'number': 1,
                '$class': cls('LXDMXUniverse')})
fixtures = {}
for key, short, address, profile_uuid in [('par1', 'PAR L', 1, U_PAR), ('par2', 'PAR R', 6, U_PAR),
                                          ('mh1', 'MH 1', 20, U_HEAD), ('haze', 'Hazer', 40, U_HAZE)]:
    fixtures[key] = add({
        'shortName': text(short), 'comments': text(''), 'address': address, 'instanceCount': 1,
        'UUID': nsuuid(F[key]), 'universeUUID': nsuuid('D0000000-0000-4000-8000-000000000001'), 'universe': universe,
        'fixtureProfileUUID': nsuuid(profile_uuid), 'personalityIndex': 0, 'ignoresMasterIntensity': False,
        'flexWidth': 1, 'flexHeight': 1, 'panLowerLimit': math.nan, 'panUpperLimit': math.nan,
        'tiltLowerLimit': math.nan, 'tiltUpperLimit': math.nan, 'externalReference': text(''),
        '$class': cls('LXDMXFixture', ['LXDMXFixture', 'LXFixture', 'NSObject'])})
objects[int(universe)]['fixtures'] = array(list(fixtures.values()))

stage_items = [add({'fixture': fixtures[key], 'center': text(center), '$class': cls('LXFixtureCanvasItem')})
               for key, center in [('par1', '{200, 300}'), ('par2', '{600, 300}'), ('mh1', '{400, 150}'), ('haze', '{400, 450}')]]
stage = add({'name': text('Bühne'), 'items': array(stage_items), 'size': text('{800, 600}'), '$class': cls('LXStage')})


def fpstore(spec, effects=None):
    umbrella = {}
    for key, (features, segment, fixture_container) in spec.items():
        umbrella[F[key]] = {'definedFeatures': features, 'fixtureContainer': fixture_container, 'segmentContainers': [segment]}
    body = {'isMutable': False, 'umbrellaContainers': umbrella}
    if effects:
        body['effects'] = effects
    return add(plistlib.dumps(body, fmt=plistlib.FMT_BINARY))


def preset(name, uid, spec, effects=None, duration=None):
    body = {'name': text(name), 'UUID': nsuuid(uid), 'active': False, 'childNodes': EMPTY, 'fpStore': fpstore(spec, effects),
            '$class': cls('LXPreset')}
    if duration is not None:
        body['duration'] = duration
    return add(body)


HAZE_KEY = f'custom--{U_HAZE.upper()}--0--0'
FAN_KEY = f'custom--{U_HAZE.upper()}--0--1'
red = preset('Rot', 'E0000000-0000-4000-8000-000000000001', {
    'par1': (['Color'], {'color': [color(1, 0, 0)], 'xfadeToColor': 1.0}, {}),
    'par2': (['Color'], {'color': [color(1, 0, 0)], 'xfadeToColor': 1.0}, {})})
blue = preset('Blau', 'E0000000-0000-4000-8000-000000000002', {
    'par1': (['Color'], {'color': [color(0, 0, 1)], 'xfadeToColor': 1.0}, {}),
    'par2': (['Color'], {'color': [color(0, 0, 1)], 'xfadeToColor': 1.0}, {})})
full = preset('Voll', 'E0000000-0000-4000-8000-000000000003', {
    'par1': (['Intensity'], {'intensity': 1.0}, {}), 'par2': (['Intensity'], {'intensity': 1.0}, {})})
half = preset('Halb', 'E0000000-0000-4000-8000-000000000004', {
    'par1': (['Intensity'], {'intensity': 0.5}, {}), 'par2': (['Intensity'], {'intensity': 0.5}, {})})
position = preset('MH Publikum', 'E0000000-0000-4000-8000-000000000005', {
    'mh1': (['Intensity', 'PanTilt', 'Shutter', 'Speed'], {'intensity': 1.0, 'panAngle': -0.5, 'tiltAngle': 1.2, 'shutterState': 1},
            {'speedMode': 1, 'vectorSpeed': 1.0})})
hazer = preset('Haze hoch', 'E0000000-0000-4000-8000-000000000006', {
    'haze': ([HAZE_KEY, FAN_KEY], {}, {HAZE_KEY: [2, 0.0], FAN_KEY: [0, 0.75]})})
pulse = preset('Puls', 'E0000000-0000-4000-8000-000000000007', {
    'par1': (['Intensity'], {'intensity': 1.0}, {}), 'par2': (['Intensity'], {'intensity': 1.0}, {})},
    effects=[{'effectClass': 1000, 'feature': 'Intensity', 'extent': {F['par1']: {'all': {}}, F['par2']: {'all': {}}},
              'parameters': b'\x01\x02opaque', 'pixelOrder': {'type': 65536}, 'pixelOrderGranularity': 0}])

colors = add({'name': text('Farben'), 'UUID': nsuuid('F0000000-0000-4000-8000-000000000001'),
              'childNodes': array([red, blue], 'NSMutableArray'), 'presetsAreMutuallyExclusive': True, '$class': cls('LXPresetGroup')})
step_a = preset('Schritt Rot', 'E0000000-0000-4000-8000-000000000011', {
    'par1': (['Color'], {'color': [color(1, 0, 0)], 'xfadeToColor': 1.0}, {}),
    'par2': (['Color'], {'color': [color(0, 0, 1)], 'xfadeToColor': 1.0}, {})}, duration=-1.0)
step_b = preset('Schritt Blau', 'E0000000-0000-4000-8000-000000000012', {
    'par1': (['Color'], {'color': [color(0, 0, 1)], 'xfadeToColor': 1.0}, {}),
    'par2': (['Color'], {'color': [color(1, 0, 0)], 'xfadeToColor': 1.0}, {})}, duration=2.0)
chase = add({'name': text('Wechsel'), 'UUID': nsuuid('F0000000-0000-4000-8000-000000000002'), 'active': False,
             'childNodes': array([step_a, step_b]), 'presetsAreMutuallyExclusive': False, 'random': False, 'beatQuantum': 1,
             'reversed': False, 'holdDuration': 1.0, 'hasVariableFadeTimes': False, 'autoreverses': False, 'beatMultiplier': 24,
             'speed': 1.0, 'crossfadeDuration': 0.5, 'smoothesFixtureMovements': False,
             'usesConstantFixtureMovementVelocity': False, 'repeatCount': 0, 'beatControlled': False, 'beatOffset': 0,
             'freezesAtEnd': False, '$class': cls('LXSequence')})
root = add({'name': text('Presets'), 'UUID': nsuuid('F0000000-0000-4000-8000-000000000000'),
            'childNodes': array([colors, full, half, position, hazer, pulse, chase], 'NSMutableArray'),
            'presetsAreMutuallyExclusive': False, '$class': cls('LXRootPresetGroup')})


def cue(name, uid, presets, fade_in=1.0, fade_out=2.0, priority=1, hold=-1.0, startup=False, intensity=1.0):
    orphan = add({'name': text('Cue Orphan Presets Group'), 'UUID': nsuuid(str(uuid.uuid4())), 'childNodes': EMPTY,
                  'presetsAreMutuallyExclusive': False, '$class': cls('LXRootPresetGroup')})
    return add({'name': text(name), 'UUID': nsuuid(uid), 'active': False, 'activateAtStartup': startup,
                'activateAtShutdown': False, 'excludeFromLiveTriggers': False, 'requiresUnlockedApp': False,
                'fadeInDuration': fade_in, 'fadeOutDuration': fade_out, 'fadeDuration': 0.5, 'holdDuration': hold,
                'priority': priority, 'intensity': intensity, 'presets': array(presets), 'orphanPresetsGroup': orphan,
                'metaModifiers': EMPTY_DICT, 'metaModifierDefaults': EMPTY_DICT, 'activeSpeedModifiers': nsset([]),
                'intensityFeatures': UID(0), '$class': cls('LXCue', ['LXCue', 'LXCueObjC', 'NSObject'])})


cue_red = cue('Rot voll', '90000000-0000-4000-8000-000000000001', [red, full], startup=True)
cue_blue = cue('Blau halb', '90000000-0000-4000-8000-000000000002', [blue, half], fade_in=0.0, fade_out=0.0, priority=2)
cue_mover = cue('Mover', '90000000-0000-4000-8000-000000000003', [position], priority=3, hold=4.0)
cue_chase = cue('Wechsel', '90000000-0000-4000-8000-000000000004', [chase, full])


def button(cue_ref, rect, colour=None, behavior=0):
    return add({'cue': cue_ref, 'rect': text(rect), 'type': 0, 'behavior': behavior, 'vertical': False, 'titleAlignment': 0,
                'titleUnderlineStyle': 0, 'clusterRequiresSelection': False,
                'colorName': text(colour) if colour else UID(0), 'titleFont': UID(0), '$class': cls('LXCpanButton')})


b1, b2 = button(cue_red, '{{20, 60}, {120, 60}}', 'Red'), button(cue_blue, '{{150, 60}, {120, 60}}', 'Blue', behavior=1)
b3, b4 = button(cue_mover, '{{20, 200}, {120, 60}}', 'Purple'), button(cue_chase, '{{150, 200}, {120, 60}}')
one = add(1.0)
frame = add({'name': text('Farben'), 'UUID': nsuuid('80000000-0000-4000-8000-000000000001'), 'rect': text('{{10, 30}, {270, 110}}'),
             'members': nsset([b1, b2]), 'showsBackButton': True, 'showsForwardButton': True, 'priority': 5,
             'titleAlignment': 0, 'titleUnderlineStyle': 0, 'titleFont': UID(0),
             'metaModifiers': add({'NS.keys': [add('fadeTime'), add('intensity'), add('speed')], 'NS.objects': [one, one, one],
                                   '$class': cls('NSDictionary')}),
             'metaModifierDefaults': EMPTY_DICT, 'activeSpeedModifiers': nsset([]),
             '$class': cls('LXCpanFrame', ['LXCpanFrame', 'LXCanvasItem', 'LXCanvasItemObjC', 'NSObject'])})
label = add({'strokeWidth': 0.0, 'autoAdjustsWidth': False, 'center': text('{150, 175}'), 'unrotatedSize': text('{260, 30}'),
             'opacity': 1.0, 'contents': add({'NSString': mstring('Bewegung'), 'NSDelegate': UID(0), 'NSAttributes': EMPTY_DICT,
                                              '$class': cls('NSTextStorage')}),
             '$class': cls('LXTextCanvasItem', ['LXTextCanvasItem', 'LXGraphicalCanvasItem', 'LXCanvasItem', 'LXCanvasItemObjC', 'NSObject'])})
page = add({'name': text('Gottesdienst'), 'UUID': nsuuid('70000000-0000-4000-8000-000000000001'),
            'items': array([b1, b2, frame, label, b3, b4]), 'fadeDuration': 0.3, '$class': cls('LXControlPanel')})


def binding(trigger, cue_ref_uuid, behavior):
    action = add({'params': dictionary({'type': add('ToggleCue'), 'activationBehavior': add(behavior),
                                        'cueUUID': nsuuid(cue_ref_uuid)}), '$class': cls('LXAction')})
    return add({'UUID': nsuuid(str(uuid.uuid4())), 'trigger': trigger, 'action': action, '$class': cls('LXBinding')})


midi = add({'endpointName': UID(0), 'channel': 0, 'note': 36, 'commandType': 159, 'feedbackType': 0, 'onOff': False,
            'shift': 0, 'triggerType': 0, '$class': cls('LXMIDITrigger')})
shortcut = dictionary({'keyCode': add(18), 'modifierFlags': add(0), 'characters': add('1'), 'charactersIgnoringModifiers': add('1')})
key = add({'triggerType': 0, 'shortcut': shortcut, '$class': cls('LXKeyTrigger')})


def category(identifier, bindings):
    configuration = add({'name': text('Default'), 'UUID': nsuuid(str(uuid.uuid4())), 'categoryIdentifier': text(identifier),
                         'bindings': array(bindings), '$class': cls('LXBindingsConfiguration')})
    return add({'identifier': text(identifier), 'configurations': array([configuration]), 'currentConfiguration': configuration,
                'liveBindingsConfiguration': UID(0), '$class': cls('LXBindingsCategory')})


top = {
    'universes': array([universe]), 'fixtureProfiles': array([par, head, haze]), 'rootPresetGroup': root,
    'stages': array([stage]), 'livePanels': array([page]), 'selectedLivePanel': page,
    'MIDIBindingsCategory': category('LXMIDIBindingsCategory', [binding(midi, '90000000-0000-4000-8000-000000000001', 0)]),
    'keyBindingsCategory': category('LXKeyBindingsCategory', [binding(key, '90000000-0000-4000-8000-000000000002', 1)]),
    'DMXBindingsCategory': category('LXDMXBindingsCategory', []),
    'movementPaths': EMPTY, 'fadeCurves': EMPTY, 'appVersion': text('5.9.1'), 'requiredAppVersion': text('5.0'),
    'panAnglesIncludeInversion': add(False),
}
archive = {'$version': 100000, '$archiver': 'NSKeyedArchiver', '$top': top, '$objects': objects}
target = Path(__file__).resolve().parent.parent / 'test' / 'fixtures' / 'demo.lightkeyproj'
target.write_bytes(plistlib.dumps(archive, fmt=plistlib.FMT_BINARY))
print(f'{target} · {len(objects)} Objekte')
