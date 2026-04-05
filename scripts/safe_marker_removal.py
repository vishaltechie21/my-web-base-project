import os
import re

def only_remove_markers(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            lines = f.readlines()
    except:
        return False

    new_lines = []
    marker_patterns = [
        re.compile(r'^<  :.*$'),
        re.compile(r'^\s*=\s*$'),
        re.compile(r'^> :.*$')
    ]
    
    modified = False
    for line in lines:
        is_marker = False
        stripped = line.strip()
        for p in marker_patterns:
            if p.match(stripped):
                is_marker = True
                break
        
        if is_marker:
            modified = True
            continue
        new_lines.append(line)

    if modified:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.writelines(new_lines)
        return True
    return False

root_dir = r"c:\Users\user\Documents\fp\Maxpine_CRM\client\src"

modified_count = 0
for root, dirs, files in os.walk(root_dir):
    for name in files:
        if name.endswith(('.ts', '.tsx', '.js', '.jsx')):
            filepath = os.path.join(root, name)
            if only_remove_markers(filepath):
                modified_count += 1

print(f"Removed marker lines from {modified_count} files.")
