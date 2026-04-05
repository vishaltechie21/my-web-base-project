import os
import re

def deep_deduplicate(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except:
        return False

    # 1. First, remove ALL lone markers. 
    # Lone markers are usually just garbage lines introduced by bad merges.
    # We remove them regardless of what's around them to restore syntax.
    
    marker_patterns = [
        re.compile(r'^<  :[^\n]*\n?', re.MULTILINE),
        re.compile(r'^\s*=\s*\n?', re.MULTILINE),
        re.compile(r'^> :[^\n]*\n?', re.MULTILINE)
    ]
    
    new_content = content
    for p in marker_patterns:
        new_content = p.sub('', new_content)
        
    # 2. Simple line deduplication (if identical lines follow each other)
    lines = new_content.splitlines()
    if not lines:
        return False
        
    deduped_lines = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # Ignore empty lines for duplication check
        if line.strip():
            # Look ahead for up to 5 lines to find exact match
            # This handles small gaps or slightly different spacing
            is_dup = False
            for j in range(1, 4):
                if i + j < len(lines) and lines[i+j].strip() == line.strip():
                    # If we found a duplicate very close, we might want to skip this one
                    # but only if it's safe (e.g. not a closing brace)
                    if len(line.strip()) > 5: # Skip very short lines like '}'
                         is_dup = True
                         break
            if is_dup:
                i += 1
                continue
        deduped_lines.append(line)
        i += 1
        
    new_content = '\n'.join(deduped_lines)

    if new_content != content:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(new_content)
        return True
    return False

root_dir = r"c:\Users\user\Documents\fp\Maxpine_CRM\client\src"

modified_count = 0
for root, dirs, files in os.walk(root_dir):
    for name in files:
        if name.endswith(('.ts', '.tsx', '.js', '.jsx')):
            filepath = os.path.join(root, name)
            if deep_deduplicate(filepath):
                modified_count += 1

print(f"Deep deduplicated and cleaned {modified_count} files.")
